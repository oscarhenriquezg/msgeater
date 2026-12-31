// Se compila antes de firmar, con las arquitecturas del ejecutable de cada edición.
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';

export default async ({ electronPlatformName, appOutDir, packager }) => {
  if (electronPlatformName !== 'darwin') return;
  const name = packager.appInfo.productFilename;
  const bin = join(appOutDir, name + '.app', 'Contents', 'MacOS');
  const archs = execFileSync('lipo', ['-archs', join(bin, name)], {encoding:'utf8'}).trim().split(/\s+/);
  const helper = join(bin, 'MsgEaterAssociations');
  execFileSync('xcrun', [
    'clang', ...archs.flatMap(arch => ['-arch', arch]), '-mmacosx-version-min=12.0',
    '-fobjc-arc', '-framework', 'AppKit', '-framework', 'UniformTypeIdentifiers',
    join(import.meta.dirname, 'associate-mac.m'), '-o', helper
  ], {stdio:'inherit'});
  // La firma del ejecutable principal valida el código anidado, incluida la
  // arquitectura Intel que clang no firma automáticamente.
  execFileSync('codesign', ['--force', '--sign', '-', helper], {stdio:'inherit'});
  execFileSync('codesign', ['--verify', '--strict', '--all-architectures', helper], {stdio:'inherit'});
};
