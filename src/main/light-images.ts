import { lookup } from 'node:dns/promises';
import { get } from 'node:https';
import { isIP } from 'node:net';
import ipaddr from 'ipaddr.js';
import { webUrl } from '@shared/light-links';

export const MAX_IMAGE = 5 * 1024 * 1024;

export function publicAddress(address: string): boolean {
  if (!isIP(address)) return false;
  const parsed = ipaddr.process(address);
  return parsed.range() === 'unicast' && (parsed.kind() === 'ipv4' || /^[23]/.test(parsed.toString()));
}

export function imageUrl(raw: string): URL | null {
  const url = webUrl(raw);
  if (!url || url.protocol !== 'https:' || url.port) return null;
  const host = url.hostname.replace(/^\[|\]$/g, '').replace(/\.$/, '');
  if (isIP(host) ? !publicAddress(host) : !host.includes('.') || /\.(local|internal|localhost|lan|home|arpa)$/i.test(host)) return null;
  return url;
}

export async function readImage(type: string, stream: AsyncIterable<Uint8Array>): Promise<string | null> {
  const mime = type.split(';')[0]!.trim().toLowerCase();
  if (!/^image\/(png|jpeg|gif|webp|avif|bmp)$/.test(mime)) return null;
  const chunks: Uint8Array[] = [];
  let size = 0;
  for await (const chunk of stream) {
    size += chunk.length;
    if (size > MAX_IMAGE) return null;
    chunks.push(chunk);
  }
  return size ? 'data:' + mime + ';base64,' + Buffer.concat(chunks).toString('base64') : null;
}

// Una petición por URL elegida. El destino se fija a la IP comprobada y se
// conserva el hostname original para TLS. No seguir redirecciones ni enviar cookies.
export async function fetchImage(raw: string, cancel: AbortSignal): Promise<string | null> {
  const url = imageUrl(raw);
  if (!url || cancel.aborted) return null;
  const signal = AbortSignal.any([cancel, AbortSignal.timeout(12000)]);
  try {
    const host = url.hostname.replace(/^\[|\]$/g, '');
    const addr = await Promise.race([
      lookup(host),
      new Promise<null>(resolve => signal.addEventListener('abort', () => resolve(null), {once:true}))
    ]);
    if (!addr || signal.aborted || !publicAddress(addr.address)) return null;
    return await new Promise<string | null>((resolve) => {
      const req = get(url, {
        agent: false, signal, family: addr.family,
        lookup: (_host, _options, cb) => cb(null, addr.address, addr.family),
        headers: { Accept: 'image/png,image/jpeg,image/webp,image/gif,image/avif,image/bmp' }
      }, async response => {
        try {
          if (response.statusCode !== 200 || Number(response.headers['content-length']) > MAX_IMAGE) {
            resolve(null);
          } else {
            resolve(await readImage(response.headers['content-type'] ?? '', response));
          }
        } catch { resolve(null); }
        finally { response.destroy(); }
      });
      req.once('error', () => resolve(null));
    });
  } catch { return null; }
}
