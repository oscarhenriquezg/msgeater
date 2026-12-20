export { Buffer } from 'buffer/';
export { default as process } from 'process/browser.js';

// Dentro del worker de Light, los decodificadores de PostalMime juntan partes
// binarias con new Blob(chunks).arrayBuffer(). En WebKit con file://, releer
// ese blob puede fallar. Unir los bytes en memoria conserva offsets y longitud.
// esbuild inyecta este símbolo sólo en el bundle del worker, sin tocar el DOM.
export class Blob {
  constructor(chunks) {
    this.chunks = chunks.map(part => {
      if (ArrayBuffer.isView(part)) return new Uint8Array(part.buffer, part.byteOffset, part.byteLength);
      if (part instanceof ArrayBuffer) return new Uint8Array(part);
      throw new TypeError('Expected a binary MIME chunk');
    });
  }

  async arrayBuffer() {
    const bytes = new Uint8Array(this.chunks.reduce((size, part) => size + part.byteLength, 0));
    let offset = 0;
    for (const part of this.chunks) {
      bytes.set(part, offset);
      offset += part.byteLength;
    }
    return bytes.buffer;
  }
}
