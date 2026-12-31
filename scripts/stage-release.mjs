// Mismo conjunto de archivos en local y en el borrador de GitHub. Lista cerrada
// para que una compilación anterior en release/ no se mezcle con la nueva.
import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { copyFile, mkdir, mkdtemp, readFile, rename, rm, stat, writeFile } from 'node:fs/promises';
import { basename, join } from 'node:path';

const { version } = JSON.parse(await readFile('package.json', 'utf8'));
if (!/^\d+\.\d+\.\d+$/.test(version)) throw new Error('Se requiere una versión estable.');
if (process.env.GITHUB_REF_TYPE === 'tag' && process.env.GITHUB_REF_NAME !== 'v' + version) {
  throw new Error('El tag y package.json deben coincidir.');
}
const full = 'release/MsgEater-' + version + '-';
const light = 'release/light/MsgEater-Light-' + version + '-';
const sources = [
  full + 'amd64.deb', full + 'x86_64.AppImage', full + 'x86_64.rpm',
  full + 'universal-mac.zip', full + 'universal.dmg',
  light + 'amd64.deb', light + 'x86_64.AppImage',
  light + 'macOS-universal.zip', light + 'macOS-universal.dmg',
  'dist/MsgEater-Light.html', 'scripts/install.sh'
];
for (const file of sources) {
  const info = await stat(file);
  if (!info.isFile() || !info.size) throw new Error('Archivo ausente o vacío ' + file);
  if (file.endsWith('.AppImage') && info.size > 150 * 1024 * 1024) {
    throw new Error('El AppImage supera los 150 MiB ' + file);
  }
}

await mkdir('release', { recursive: true });
const target = join('release', version);
const staging = await mkdtemp('release/.staging-');
try {
  const sums = [];
  for (const file of sources) {
    const name = basename(file);
    const destination = join(staging, name);
    await copyFile(file, destination);
    const sha = createHash('sha256');
    for await (const chunk of createReadStream(destination)) sha.update(chunk);
    sums.push(sha.digest('hex') + '  ' + name + '\n');
  }
  await writeFile(join(staging, 'SHA256SUMS'), sums.join(''));
  // No reemplazar un directorio existente con archivos de otra compilación.
  await rename(staging, target);
  console.log('Paquetes y SHA256SUMS en ' + target);
} catch (error) {
  await rm(staging, { recursive: true, force: true });
  throw error;
}
