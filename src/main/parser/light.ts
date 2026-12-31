import PostalMime, { type Address } from 'postal-mime';
import type { LoadResult, MsgRecipient } from '@shared/types';
import { bestSmtpAddress, displayName } from './address';
import { isCfbf, emlBytes } from './detect';
import { MsgAdapter } from './MsgAdapter';
import { plainTextToHtml } from './rtf';
import { MAX_ATTACHMENTS, MAX_INLINE_IMAGE_BYTES, MAX_TOTAL_INLINE_BYTES } from './limits';

function addresses(list: Address[] = [], type: MsgRecipient['type']): MsgRecipient[] {
  return list.flatMap(a => a.group ?? [a]).map(a => ({
    name: displayName(a.name), email: bestSmtpAddress(a.address), type
  }));
}

// En Light los bytes permanecen en el worker. La falta de Web Crypto no impide leer.
async function digest(bytes: Uint8Array): Promise<string | undefined> {
  try {
    const hash = await globalThis.crypto.subtle.digest('SHA-256', Uint8Array.from(bytes));
    return Array.from(new Uint8Array(hash), b => b.toString(16).padStart(2, '0')).join('');
  } catch { return undefined; }
}

export async function readLight(bytes: ArrayBuffer): Promise<LoadResult> {
  const input = Buffer.from(bytes);
  if (isCfbf(input)) {
    const parsed = MsgAdapter.parse(input, '', true);
    if (parsed.ok && parsed.document.attachments.length) {
      const hashes = new Map(MsgAdapter.getAttachmentHashes(input, digest).map(h => [h.id, h.sha256]));
      for (const file of parsed.document.attachments) file.sha256 = await hashes.get(file.id);
    }
    return parsed;
  }
  const eml = emlBytes(input);
  if (!eml) return { ok: false, error: { code: 'not-cfbf' } };

  const mail = await PostalMime.parse(eml, { forceRfc822Attachments: true });
  let html = mail.html || plainTextToHtml(mail.text ?? '');
  let budget = MAX_TOTAL_INLINE_BYTES;
  const attachments = await Promise.all(mail.attachments.slice(0, MAX_ATTACHMENTS).map(async (a, id) => {
    const size = typeof a.content === 'string' ? a.content.length : a.content.byteLength;
    const cid = a.contentId?.replace(/^<|>$/g, '');
    const isInline = !!cid && html.includes('cid:' + cid) &&
      /^image\/(png|jpe?g|webp|gif|bmp)$/i.test(a.mimeType);
    if (isInline && size <= MAX_INLINE_IMAGE_BYTES && size <= budget && typeof a.content !== 'string') {
      const uri = 'data:' + a.mimeType + ';base64,' + Buffer.from(new Uint8Array(a.content)).toString('base64');
      const parts = html.split('cid:' + cid);
      const cost = (parts.length - 1) * uri.length;
      if (cost <= budget) {
        html = parts.join(uri);
        budget -= cost;
      }
    }
    const sha256 = typeof a.content === 'string' ? undefined : await digest(new Uint8Array(a.content));
    return { id, sha256, fileName: a.filename || '#' + (id + 1), size, isInline, extension: '', isEmbeddedMsg: false };
  }));
  return { ok: true, document: {
    sourcePath: '', bodyHtml: html, bodySource: mail.html ? 'html' : 'plaintext', attachments,
    metadata: {
      subject: mail.subject ?? '',
      from: addresses(mail.from ? [mail.from] : [], 'to')[0] ?? { name: '', email: '' },
      recipients: [...addresses(mail.to, 'to'), ...addresses(mail.cc, 'cc'), ...addresses(mail.bcc, 'bcc')],
      sentDate: mail.date, messageClass: 'RFC822', hasSignature: false
    }
  } };
}
