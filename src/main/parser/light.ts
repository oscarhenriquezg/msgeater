import PostalMime, { type Address } from 'postal-mime';
import type { LoadResult, MsgRecipient } from '@shared/types';
import { bestSmtpAddress } from './address';
import { isCfbf, looksLikeEml, emlxToEml } from './detect';
import { MsgAdapter } from './MsgAdapter';
import { plainTextToHtml } from './rtf';
import { MAX_ATTACHMENTS, MAX_INLINE_IMAGE_BYTES, MAX_TOTAL_INLINE_BYTES } from './limits';

function addresses(list: Address[] = [], type: MsgRecipient['type']): MsgRecipient[] {
  return list.flatMap(a => a.group ?? [a]).map(a => ({
    name: a.name, email: bestSmtpAddress(a.address), type
  }));
}

// Sólo datos de lectura. Sin API de disco, IPC de Electron ni extracción de adjuntos.
export async function readLight(bytes: ArrayBuffer): Promise<LoadResult> {
  const input = Buffer.from(bytes);
  if (isCfbf(input)) return MsgAdapter.parse(input, '', true);
  const eml = looksLikeEml(input) ? input : emlxToEml(input);
  if (!eml) return { ok: false, error: { code: 'not-cfbf' } };

  const mail = await PostalMime.parse(eml, { forceRfc822Attachments: true });
  let html = mail.html || plainTextToHtml(mail.text ?? '');
  let budget = MAX_TOTAL_INLINE_BYTES;
  const attachments = mail.attachments.slice(0, MAX_ATTACHMENTS).map((a, id) => {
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
    return { id, fileName: a.filename || '#' + (id + 1), size, isInline, extension: '', isEmbeddedMsg: false };
  });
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
