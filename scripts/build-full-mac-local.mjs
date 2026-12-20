// Compilación de desarrollo para el propio Mac. No distribuye ni instala la app.
import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
import { existsSync } from 'node:fs';

if (process.platform !== 'darwin' || !['arm64','x64'].includes(process.arch)) {
  throw new Error('Se requiere macOS con Node para Apple Silicon o Intel.');
}
const run = (cmd, args) => execFileSync(cmd, args, {stdio:'inherit'});
const apple = process.arch === 'arm64';
const app = resolve('release/full-local', apple ? 'mac-arm64' : 'mac', 'MsgEater.app');
run(resolve('node_modules/.bin/electron-vite'), ['build']);
run(resolve('node_modules/.bin/electron-builder'), [
  '--config', 'electron-builder.yml', '-c.directories.output=release/full-local', '--mac', '--dir', apple ? '--arm64' : '--x64',
  '--publish', 'never', '-c.mac.identity=-', '-c.mac.hardenedRuntime=false',
  '-c.mac.notarize=false', '-c.mac.bundleVersion=0.8.2', '-c.mac.bundleShortVersion=0.8.0'
]);
if (!existsSync(resolve(app, 'Contents/_CodeSignature/CodeResources'))) {
  throw new Error('Falta la firma del paquete. No se completó la compilación local.');
}
run('/usr/bin/codesign', ['--verify', '--deep', '--strict', '--verbose=2', app]);
console.log('Compilación local verificada en ' + app);
