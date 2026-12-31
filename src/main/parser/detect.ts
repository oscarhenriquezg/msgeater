/**
 * Punto de entrada único para cualquier mensaje soportado.
 * La detección es por contenido, no por extensión (FR-05: extensiones
 * renombradas no deben confundir al visor).
 */

const CFBF_MAGIC = Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]);

export function isCfbf(buffer: Buffer): boolean {
  return buffer.length >= 8 && buffer.subarray(0, 8).equals(CFBF_MAGIC);
}

/** Heurística RFC 5322: el archivo empieza con cabeceras "Nombre: valor". */
export function looksLikeEml(buffer: Buffer): boolean {
  const head = buffer.subarray(0, 2048).toString('latin1');
  return /^[\x21-\x39\x3b-\x7e]+:/.test(head);
}

/**
 * EMLX (Apple Mail): primera línea con el nº de bytes del mensaje, luego el
 * RFC 5322 y finalmente un plist de metadatos. Se devuelve el mensaje RFC 5322
 * (las N bytes indicadas) listo para el parser EML, o null si no es EMLX.
 */
export function emlxToEml(buffer: Buffer): Buffer | null {
  const nl = buffer.subarray(0, 17).indexOf(0x0a);
  if (nl <= 0 || nl > 16) return null;
  const firstLine = buffer.subarray(0, nl).toString('latin1').trim();
  if (!/^\d+$/.test(firstLine)) return null;
  const length = parseInt(firstLine, 10);
  const start = nl + 1;
  if (!Number.isSafeInteger(length) || length > buffer.length - start) return null;
  const message = buffer.subarray(start, start + length);
  return looksLikeEml(message) ? message : null;
}

/** El mismo bloque RFC 5322 para lectura, código fuente y exportación a EML. */
export function emlBytes(buffer: Buffer): Buffer | null {
  return looksLikeEml(buffer) ? buffer : emlxToEml(buffer);
}
