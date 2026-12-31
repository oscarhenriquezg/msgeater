import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';

const script = readFileSync(join(import.meta.dirname, '../../scripts/install.sh'), 'utf8');
const full = 'MsgEater-0.9.0-x86_64.AppImage';
const light = 'MsgEater-Light-0.9.0-x86_64.AppImage';
const mac = 'MsgEater-Light-0.9.0-macOS-universal.zip';
const deb = 'MsgEater-0.9.0-amd64.deb';
const rpm = 'MsgEater-0.9.0-x86_64.rpm';
const read = (path: string) => readFileSync(path, 'utf8');
let root: string, home: string, bin: string, release: string, temp: string;
let platform: string, arch: string, distro: string, answers: string;

function mock(name: string, body: string) {
  writeFileSync(join(bin, name), '#!/bin/bash\nset -eu\n' + body + '\n', { mode: 0o755 });
}

function publish(names: string[]) {
  const lines = names.map(name => {
    const data = 'contenido de ' + name;
    writeFileSync(join(release, name), data);
    return createHash('sha256').update(data).digest('hex') + '  ' + name;
  });
  writeFileSync(join(release, 'SHA256SUMS'), lines.join('\n') + '\n');
}

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'installer-'));
  home = join(root, 'mi usuario');
  release = join(root, 'mis paquetes');
  temp = join(root, 'temp');
  bin = join(root, 'bin');
  for (const dir of [home, release, bin, temp]) mkdirSync(dir);
  answers = '';
  platform = 'Linux';
  arch = 'x86_64';
  distro = 'debian';
  mock('uname', 'if [ "$1" = -s ]; then echo "$OS_NAME"; else echo "$ARCH_NAME"; fi');
  mock('sudo', 'echo "$*" >> "$HOME/sudo"');
  for (const name of ['dpkg', 'dpkg-query', 'rpm', 'trash', 'apt-get', 'dnf', 'update-desktop-database']) mock(name, 'exit 1');
  mock('curl', [
    'while [ "$1" != -o ]; do shift; done',
    'echo "$3" >> "$HOME/urls"',
    'cp "$RELEASE/${3##*/}" "$2"'
  ].join('\n'));
  publish([light, full, mac, deb, rpm]);
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

// Aislar el sistema, las aplicaciones globales y las respuestas del terminal.
function run(...args: string[]) {
  writeFileSync(join(home, 'os-release'), 'ID=' + distro + '\n');
  const source = script.replaceAll('/etc/os-release', '"$HOME/os-release"')
    .replace('system_app="/Applications/', 'system_app="$HOME/global/')
    .replace('3</dev/tty', '3<&0').replace('>/dev/tty', '>&2');
  const result = spawnSync('/bin/bash', ['-c', source, '--', ...args], {
    cwd: root, encoding: 'utf8', timeout: 5000, input: answers,
    env: {
      PATH: bin + ':/usr/bin:/bin', HOME: home, TMPDIR: temp, RELEASE: release,
      OS_NAME: platform, ARCH_NAME: arch
    }
  });
  expect(result.error).toBeUndefined();
  expect(readdirSync(temp)).toEqual([]);
  return result;
}

it('one-liner de Full y Light usa el tag del manifiesto y mantiene ambas ediciones', () => {
  for (const flag of ['--full', '--light']) {
    const result = run('--appimage', flag);
    expect(result.status, result.stderr).toBe(0);
  }
  const urls = read(join(home, 'urls')).trim().split('\n');
  const base = 'https://github.com/oscarhenriquezg/msgeater/releases/';
  expect(urls).toEqual([full, light].flatMap(name => [
    base + 'latest/download/SHA256SUMS', base + 'download/v0.9.0/' + name
  ]));
  for (const [name, id, asset] of [['MsgEater', 'msgeater', full], ['MsgEater-Light', 'msgeater-light', light]] as const) {
    const file = join(home, '.local/bin', name + '.AppImage');
    expect(read(file)).toBe(read(join(release, asset)));
    expect(statSync(file).mode & 0o111).not.toBe(0);
    expect(read(join(home, '.local/share/applications', id + '.desktop'))).toContain('Exec="' + file + '"');
  }
  expect(existsSync(join(home, 'sudo'))).toBe(false);
});

it('un paquete alterado o ausente conserva la instalación anterior', () => {
  const args = ['--from', release, '--appimage', '--replace'];
  const installed = join(home, '.local/bin/MsgEater.AppImage');
  expect(run(...args).status).toBe(0);
  const original = read(installed);
  writeFileSync(join(release, full), 'incompleto');
  expect(run(...args).stderr).toMatch(/SHA-256.*no coincide/);
  rmSync(join(release, full));
  expect(run(...args).status).not.toBe(0);
  expect(read(installed)).toBe(original);
  expect(existsSync(join(home, 'urls'))).toBe(false);
});

it('rechaza manifiestos ambiguos, hashes inválidos y cambios de edición implícitos', () => {
  publish([light]);
  expect(run('--appimage').stderr).toContain('no contiene');
  publish([full, full.replace('0.9.0', '0.8.0')]);
  expect(run('--appimage').stderr).toContain('más de un paquete');
  writeFileSync(join(release, 'SHA256SUMS'), 'bad  ' + full + '\n');
  expect(run('--appimage').stderr).toContain('inválida');
  expect(existsSync(join(home, '.local'))).toBe(false);
});

it('detecta DEB y RPM, elige AppImage para Light en Fedora y no ejecuta sudo en simulación', () => {
  expect(run('--dry-run').stdout).toContain(deb);
  expect(existsSync(join(home, 'sudo'))).toBe(false);
  expect(run().status).toBe(0);
  distro = 'fedora';
  expect(run().status).toBe(0);
  expect(run('--light', '--dry-run').stdout).toContain(light);
  expect(read(join(home, 'sudo'))).toMatch(/apt-get install -y .*\.deb\ndnf install -y .*\.rpm/);
});

it('rechaza una plataforma incompatible antes de descargar', () => {
  arch = 'aarch64';
  expect(run().stderr).toContain('Plataforma no compatible');
  expect(run('--from').status).not.toBe(0);
  expect(existsSync(join(home, 'urls'))).toBe(false);
});

it('macOS valida el ZIP y restaura la app anterior si el reemplazo falla', () => {
  platform = 'Darwin';
  arch = 'arm64';
  const args = ['--from', release, '--light', '--replace'];
  const apps = join(home, 'Applications');
  const dest = join(apps, 'MsgEater Light.app');
  mock('ditto', [
    'dir="$4/MsgEater Light.app/Contents"',
    'mkdir -p "$dir/MacOS"',
    'touch "$dir/Info.plist" "$dir/MacOS/MsgEater Light"',
    'chmod +x "$dir/MacOS/MsgEater Light"'
  ].join('\n'));
  mock('plutil', 'if [ "$2" = CFBundleIdentifier ]; then echo io.github.oscarhenriquez.msgeater.light; else echo 0.9.0; fi');
  mock('codesign', 'exit 0');
  expect(run(...args).status).toBe(0);
  writeFileSync(join(dest, 'anterior'), 'original');
  mock('codesign', 'exit 1');
  expect(run(...args).stderr).toContain('firma');
  mock('codesign', 'exit 0');
  mock('mv', 'case "$1" in */new/*.app) exit 7 ;; esac\nexec /bin/mv "$@"');
  expect(run(...args).status).toBe(7);
  expect(read(join(dest, 'anterior'))).toBe('original');
  expect(readdirSync(apps)).toEqual(['MsgEater Light.app']);
});

it('AppImage identifica la versión por huella, pide permiso y conserva la edición paralela', () => {
  const args = ['--appimage', '--from', release];
  const previous = full.replace('0.9.0','0.8.0');
  publish([previous,light]);
  expect(run(...args).status).toBe(0);
  expect(run(...args,'--light').status).toBe(0);
  const path = join(home,'.local/bin/MsgEater.AppImage');
  const sibling = join(home,'.local/bin/MsgEater-Light.AppImage');
  publish([full,light]);
  expect(run(...args,'--dry-run').stdout).toContain('versión 0.8.0');
  const cancel = run(...args);
  expect(cancel.stderr).toContain('0.8.0 por 0.9.0');
  expect(read(path)).toContain(previous);
  answers = 's\n';
  mock('mv', 'case "$2" in */entry) exit 7 ;; esac\nexec /bin/mv "$@"');
  expect(run(...args).status).not.toBe(0);
  expect(read(path)).toContain(previous);
  rmSync(join(bin,'mv'));
  expect(run(...args).status).toBe(0);
  expect(read(path)).toContain(full);
  expect(read(sibling)).toContain(light);
  expect(run(...args,'--dry-run').stdout).toContain('versión 0.9.0');
});

it('consulta los paquetes instalados sin confundir residuos de DEB ni borrar versiones superiores', () => {
  mock('dpkg-query','echo "install ok installed 0.8.0-1"');
  mock('rpm','echo "0.10.0"');
  const simulated = run('--dry-run');
  expect(simulated.stdout).toContain('0.8.0-1 instalado (DEB)');
  expect(simulated.stdout).toContain('0.10.0 instalado (RPM)');
  expect(run().stdout).toContain('cancelada');
  expect(existsSync(join(home,'sudo'))).toBe(false);
  answers = 's\ns\n';
  expect(run().status).toBe(0);
  expect(read(join(home,'sudo'))).not.toContain('rpm -e');
  mock('dpkg-query','echo "deinstall ok config-files 0.8.0"');
  expect(run('--dry-run').stdout).not.toContain('(DEB)');
});

it('macOS ofrece retirar la copia global sólo tras instalar, con confirmación independiente', () => {
  platform = 'Darwin';
  const args = ['--from', release, '--light'];
  const global = join(home,'global/MsgEater Light.app');
  const local = join(home,'Applications/MsgEater Light.app');
  for (const path of [global,local]) {
    mkdirSync(join(path,'Contents'),{recursive:true});
    writeFileSync(join(path,'Contents/Info.plist'),'0.8.0');
  }
  mock('plutil','if [ "$2" = CFBundleIdentifier ]; then echo io.github.oscarhenriquez.msgeater.light; else cat "$4"; fi');
  mock('ditto', [
    'dir="$4/MsgEater Light.app/Contents"',
    'mkdir -p "$dir/MacOS"',
    'echo 0.9.0 > "$dir/Info.plist"',
    'touch "$dir/MacOS/MsgEater Light"',
    'chmod +x "$dir/MacOS/MsgEater Light"'
  ].join('\n'));
  mock('trash','mv "$1" "$HOME/trashed"');
  mock('codesign','exit 1');
  answers = 's\ns\n';
  expect(run(...args).status).not.toBe(0);
  expect(existsSync(global)).toBe(true);
  expect(read(join(local,'Contents/Info.plist'))).toBe('0.8.0');
  mock('codesign','exit 0');
  answers = 's\nn\n';
  const result = run(...args);
  expect(result.status,result.stderr).toBe(0);
  expect(result.stderr).toContain('Papelera');
  expect(existsSync(global)).toBe(true);
  expect(read(join(local,'Contents/Info.plist')).trim()).toBe('0.9.0');
  answers = 's\n';
  expect(run(...args,'--replace').status).toBe(0);
  expect(existsSync(global)).toBe(false);
  expect(existsSync(join(home,'trashed'))).toBe(true);
});
