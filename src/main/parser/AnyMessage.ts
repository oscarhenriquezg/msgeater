import { createHash } from 'node:crypto';
import type { LoadResult } from '@shared/types';
import { getEmlAttachment, getEmlAttachmentHashes, parseEml } from './EmlAdapter';
import { MsgAdapter } from './MsgAdapter';

import { isCfbf, looksLikeEml, emlxToEml } from './detect';
export { isCfbf } from './detect';

export async function parseAny(buffer: Buffer, sourcePath: string): Promise<LoadResult> {
  if (isCfbf(buffer)) return MsgAdapter.parse(buffer, sourcePath);
  if (looksLikeEml(buffer)) return parseEml(buffer, sourcePath);
  const emlx = emlxToEml(buffer);
  if (emlx) return parseEml(emlx, sourcePath);
  return { ok: false, error: { code: 'not-cfbf' } };
}

export async function getAnyAttachment(
  buffer: Buffer,
  attachmentId: number
): Promise<{ fileName: string; content: Uint8Array } | null> {
  if (isCfbf(buffer)) return MsgAdapter.getAttachmentContent(buffer, attachmentId);
  const eml = looksLikeEml(buffer) ? buffer : emlxToEml(buffer);
  return eml ? getEmlAttachment(eml, attachmentId) : null;
}

/**
 * SHA-256 de todos los adjuntos, con un único parseo del mensaje.
 *
 * Permite comprobar un adjunto en un servicio de reputación (VirusTotal y
 * similares) **buscando por hash, sin subir el archivo**: el contenido del
 * correo nunca sale del equipo, que es justo el punto de la app.
 */
export async function getAllAttachmentHashes(
  buffer: Buffer
): Promise<{ id: number; sha256: string }[]> {
  if (isCfbf(buffer)) return MsgAdapter.getAttachmentHashes(buffer, (data) => createHash('sha256').update(data).digest('hex'));
  const eml = looksLikeEml(buffer) ? buffer : emlxToEml(buffer);
  return eml ? getEmlAttachmentHashes(eml) : [];
}
