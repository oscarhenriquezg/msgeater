import { createHash } from 'node:crypto';
import { simpleParser, type AddressObject, type ParsedMail } from 'mailparser';
import type { LoadResult, MsgDocument, MsgRecipient } from '@shared/types';
import { MAX_RAW_HEADERS_BYTES } from '@shared/types';
import { hasOfficeMacros } from '@shared/office-macros';
import { displayName, isUsableSmtp } from './address';
import { MAX_ATTACHMENTS, MAX_BODY_BYTES, MAX_INLINE_IMAGE_BYTES, MAX_TOTAL_INLINE_BYTES } from './limits';
import { plainTextToHtml } from './rtf';

/**
 * Adapter para mensajes RFC 5322 (.eml), simétrico a MsgAdapter: produce el
 * mismo MsgDocument. El cuerpo va crudo (con inline resuelto); lo sanitiza el
 * renderer (perf). mailparser queda encapsulado aquí (NFR-09).
 */

function flattenAddresses(
  value: AddressObject | AddressObject[] | undefined,
  type: MsgRecipient['type']
): MsgRecipient[] {
  const objects = Array.isArray(value) ? value : value ? [value] : [];
  return objects.flatMap((o) =>
    o.value.map((a) => {
      // Algunos .eml exportados desde Exchange llevan el DN X.500 en lugar
      // del SMTP en From/To/Cc; nunca debe propagarse a la vista ni a exports.
      const email = isUsableSmtp(a.address) ? a.address!.trim() : '';
      return { name: displayName(a.name), email, type };
    })
  );
}

function resolveBody(mail: ParsedMail): { html: string; source: MsgDocument['bodySource'] } {
  if (typeof mail.html === 'string' && mail.html.length > 0) {
    return { html: mail.html, source: 'html' };
  }
  if (mail.text) return { html: plainTextToHtml(mail.text), source: 'plaintext' };
  return { html: '', source: 'plaintext' };
}

export async function parseEml(buffer: Buffer, sourcePath: string): Promise<LoadResult> {
  if (buffer.length > MAX_BODY_BYTES * 2) {
    return { ok: false, error: { code: 'too-large' } };
  }
  let mail: ParsedMail;
  try {
    mail = await simpleParser(buffer);
  } catch (e) {
    return {
      ok: false,
      error: { code: 'parse-error', detail: e instanceof Error ? e.message : String(e) }
    };
  }

  const attachmentsRaw = (mail.attachments ?? []).slice(0, MAX_ATTACHMENTS);
  const { html: rawHtml, source } = resolveBody(mail);
  let html = rawHtml;

  // FR-09 también para EML: imágenes cid: como data: URIs.
  let budget = MAX_TOTAL_INLINE_BYTES;
  for (const a of attachmentsRaw) {
    const cid = a.cid;
    if (!cid || !html.includes(`cid:${cid}`)) continue;
    if (a.content.length > MAX_INLINE_IMAGE_BYTES || a.content.length > budget) continue;
    const mime = a.contentType || 'application/octet-stream';
    const parts = html.split(`cid:${cid}`);
    const uri = `data:${mime};base64,${a.content.toString('base64')}`;
    const cost = (parts.length - 1) * uri.length;
    if (cost > budget) continue;
    budget -= cost;
    html = parts.join(uri);
  }

  const attachments = attachmentsRaw.map((a, index) => {
    const fileName = a.filename ?? `adjunto-${index + 1}`;
    const dot = fileName.lastIndexOf('.');
    const extension = dot >= 0 ? fileName.slice(dot).toLowerCase() : '';
    return {
      id: index,
      fileName,
      extension,
      size: a.content.length,
      isInline: Boolean(a.cid && html.includes('data:')) || a.contentDisposition === 'inline',
      contentId: a.cid,
      // simpleParser ya tiene el contenido en memoria: no cuesta un parseo extra.
      hasMacros: hasOfficeMacros(a.content, extension) || undefined,
      isEmbeddedMsg:
        extension === '.msg' ||
        extension === '.eml' ||
        a.contentType === 'message/rfc822' ||
        a.contentType === 'application/vnd.ms-outlook'
    };
  });

  const document: MsgDocument = {
    metadata: {
      subject: mail.subject ?? '',
      from: {
        name: displayName(mail.from?.value[0]?.name),
        email: isUsableSmtp(mail.from?.value[0]?.address)
          ? mail.from!.value[0]!.address!.trim()
          : ''
      },
      recipients: [
        ...flattenAddresses(mail.to, 'to'),
        ...flattenAddresses(mail.cc, 'cc'),
        ...flattenAddresses(mail.bcc, 'bcc')
      ],
      sentDate: mail.date?.toISOString(),
      receivedDate: undefined,
      messageClass: 'RFC822',
      hasSignature: attachmentsRaw.some((a) => /pkcs7-signature/i.test(a.contentType ?? '')),
      importance: undefined
    },
    bodyHtml: html,
    bodySource: source,
    attachments,
    sourcePath,
    // mailparser conserva las líneas de cabecera originales; se reconstruyen
    // tal cual para poder analizarlas igual que en el caso .msg.
    rawHeaders: mail.headerLines
      ?.map((h) => h.line)
      .join('\r\n')
      .slice(0, MAX_RAW_HEADERS_BYTES)
  };
  return { ok: true, document };
}

/**
 * SHA-256 de cada adjunto de un .eml, en UN SOLO parseo.
 *
 * `simpleParser` ya materializa todos los adjuntos en memoria, así que
 * llamarlo una vez por adjunto (como haría `getEmlAttachment` en bucle) es
 * especialmente caro: se hace una pasada y se itera.
 */
export async function getEmlAttachmentHashes(
  buffer: Buffer
): Promise<{ id: number; sha256: string }[]> {
  try {
    const mail = await simpleParser(buffer);
    return (mail.attachments ?? [])
      .slice(0, MAX_ATTACHMENTS)
      .map((a, id) => ({ id, sha256: createHash('sha256').update(a.content).digest('hex') }));
  } catch {
    return [];
  }
}

/** Bytes de un adjunto de un .eml, bajo demanda (FR-10). */
export async function getEmlAttachment(
  buffer: Buffer,
  attachmentId: number
): Promise<{ fileName: string; content: Uint8Array } | null> {
  try {
    const mail = await simpleParser(buffer);
    const a = (mail.attachments ?? [])[attachmentId];
    if (!a) return null;
    return { fileName: a.filename ?? `adjunto-${attachmentId + 1}`, content: a.content };
  } catch {
    return null;
  }
}
