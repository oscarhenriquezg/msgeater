// Se compila antes de firmar, con las arquitecturas del ejecutable de cada edición.
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';

export default async ({ electronPlatformName, appOutDir, packager }) => {
  if (electronPlatformName !== 'darwin') return;
  const name = packager.appInfo.productFilename;
  const bin = join(appOutDir, name + '.app', 'Contents', 'MacOS');
  const archs = execFileSync('lipo', ['-archs', join(bin, name)], {encoding:'utf8'}).trim().split(/\s+/);
  execFileSync('xcrun', [
    'clang', ...archs.flatMap(arch => ['-arch', arch]), '-mmacosx-version-min=12.0',
    '-fobjc-arc', '-framework', 'AppKit', '-framework', 'UniformTypeIdentifiers',
    join(import.meta.dirname, 'associate-mac.m'), '-o', join(bin, 'MsgEaterAssociations')
  ], {stdio:'inherit'});
};
