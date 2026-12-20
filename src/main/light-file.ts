import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';

// Finder usa open-file. El lanzador de Linux puede entregar una ruta o una URI file://.
export function fileArgument(args: string[], cwd: string): string | undefined {
  for (const arg of args) {
    if (arg.startsWith('-')) continue;
    try {
      if (/^[a-z][a-z0-9+.-]*:/i.test(arg) && !/^file:\/\//i.test(arg)) continue;
      const path = /^file:\/\//i.test(arg) ? fileURLToPath(arg) : resolve(cwd, arg);
      if (/\.(msg|eml|emlx)$/i.test(path)) return path;
    } catch { /* URI de archivo no válida. */ }
  }
  return undefined;
}
