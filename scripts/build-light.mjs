import { build } from 'esbuild';
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';

const common = {
  write: false, bundle: true, minify: true, platform: 'browser', target: 'es2022',
  alias: { '@shared': resolve('src/shared'), stream: 'readable-stream', 'iconv-lite': resolve('node_modules/iconv-lite') }
};
const worker = await build({
  ...common, entryPoints: ['src/light/worker.js'], inject: [resolve('src/light/polyfills.js')]
});
const ui = await build({
  ...common, entryPoints: ['src/renderer/src/light.ts'],
  define: { LIGHT_WORKER: JSON.stringify(worker.outputFiles[0].text) }
});
// El hash autoriza sólo el programa del visor en el archivo autocontenido.
const script = ui.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
const hash = createHash('sha256').update(script).digest('base64');
const icon = await readFile('src/renderer/src/assets/icon-toolbar.png', 'base64');
const html = (await readFile('src/light/index.html', 'utf8'))
  .replace('<!--OPEN_ICON-->', await readFile('node_modules/lucide-static/icons/folder-open.svg', 'utf8'))
  .replace('<!--FIND_ICON-->', await readFile('node_modules/lucide-static/icons/search.svg', 'utf8'))
  .replace('/* READER_CSS */', await readFile('src/renderer/src/reader.css', 'utf8'))
  .replaceAll('ICON_DATA', icon).replace('APP_HASH', hash)
  .replace('<!--APP-->', () => '<script>' + script + '</script>');
await mkdir('dist', { recursive: true });
await writeFile('dist/MsgEater-Light.html', html);
console.log('MsgEater Light · ' + Buffer.byteLength(html) + ' bytes');

// La edición de escritorio incluye sólo el visor y su puente nativo.
// Las dependencias del escritorio Full no se copian al paquete de Light.
const pkg = JSON.parse(await readFile('package.json', 'utf8'));
const app = 'dist/light-app';
await mkdir(app, {recursive: true});
await writeFile(app + '/package.json', JSON.stringify({
  name: 'msgeater-light', desktopName: 'msgeater-light.desktop', productName: 'MsgEater Light', version: pkg.version,
  license: pkg.license, author: pkg.author, homepage: pkg.homepage,
  description: 'Visor local de correo MSG, EML y EMLX', main: 'main.cjs'
}, null, 2));
await writeFile(app + '/viewer.html', html);
await writeFile(app + '/icon.png', await readFile('build/icon.png'));
await writeFile(app + '/LICENSE.md', await readFile('LICENSE.md'));
await build({
  platform: 'node', bundle: true, target: 'node22', format: 'cjs', external: ['electron'],
  alias: {'@shared':resolve('src/shared')},
  entryPoints: {main:'src/main/light-desktop.ts',preload:'src/preload/light.ts'},
  outdir:app, outExtension:{'.js':'.cjs'}
});
