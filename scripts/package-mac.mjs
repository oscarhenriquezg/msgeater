// Genera las dos arquitecturas en el mismo paquete y comprueba la firma que
// exigirá install.sh. Sin certificado de distribución se usa una firma ad hoc.
import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';

const editions = {
  full: ['electron-builder.yml', 'release/mac-universal/MsgEater.app'],
  light: ['electron-builder.light.yml', 'release/light/mac-universal/MsgEater Light.app']
};
const requested = process.argv[2];
if (process.platform !== 'darwin') throw new Error('El empaquetado universal requiere macOS.');
if (requested && !Object.hasOwn(editions, requested)) throw new Error('Usa full o light.');
const signing = process.env.CSC_LINK || process.env.CSC_NAME ? [] : [
  '-c.mac.identity=-', '-c.mac.hardenedRuntime=false', '-c.mac.notarize=false'
];
for (const edition of requested ? [requested] : Object.keys(editions)) {
  const [config, app] = editions[edition];
  execFileSync(resolve('node_modules/.bin/electron-builder'), [
    '-c', config, '--mac', '--publish', 'never', ...signing
  ], { stdio: 'inherit' });
  execFileSync('codesign', ['--verify', '--deep', '--strict', app], { stdio: 'inherit' });
}
