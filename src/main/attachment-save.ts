import { writeFile } from 'node:fs/promises';
import { extname, join } from 'node:path';
import { sanitizeAttachmentName } from '@shared/attachment-name';

/** Guardar todos selecciona una carpeta, nunca autoriza reemplazar su contenido. */
export async function saveUniqueAttachment(dir: string, name: string, bytes: Uint8Array): Promise<string> {
  const safe = sanitizeAttachmentName(name);
  const ext = extname(safe);
  const stem = safe.slice(0, safe.length - ext.length);
  for (let i = 1; ; i++) {
    const path = join(dir, i === 1 ? safe : `${stem} (${i})${ext}`);
    try {
      // Creación exclusiva, incluso si otro proceso acaba de crear la ruta o es un enlace.
      await writeFile(path, bytes, { flag: 'wx', mode: 0o600 });
      return path;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error;
    }
  }
}
