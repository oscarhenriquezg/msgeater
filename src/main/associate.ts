import { execFile } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { copyFile, mkdir, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { app, ipcMain } from 'electron';
import type { AssociationStatus } from '@shared/associations';

const run = promisify(execFile);

/** Tipos de archivo asociables y su MIME. */
const FILE_TYPES = [
  { ext: 'msg', mime: 'application/vnd.ms-outlook', label: 'Outlook (.msg)' },
  { ext: 'eml', mime: 'message/rfc822', label: 'Email estándar (.eml)' },
  { ext: 'emlx', mime: 'application/x-emlx', label: 'Apple Mail (.emlx)' }
] as const;

function settingsPath(): string {
  return join(app.getPath('userData'), 'settings.json');
}

function readSettings(): Record<string, unknown> {
  try {
    const raw = JSON.parse(readFileSync(settingsPath(), 'utf-8')) as unknown;
    return raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

/** El usuario marcó "no volver a preguntar" en el ofrecimiento de asociación. */
export function isAssocPromptDismissed(): boolean {
  return readSettings()['assocPromptDismissed'] === true;
}

export function setAssocPromptDismissed(dismissed: boolean): void {
  try {
    writeFileSync(
      settingsPath(),
      JSON.stringify({ ...readSettings(), assocPromptDismissed: dismissed }, null, 2),
      'utf-8'
    );
  } catch {
    // sin persistencia se volverá a ofrecer; no rompe nada
  }
}

type Edition = 'full' | 'light';
const macHelper = join(process.resourcesPath, '..', 'MacOS', 'MsgEaterAssociations');

function linuxIdentity(edition: Edition) {
  const id = edition === 'light' ? 'msgeater-light' : 'msgeater';
  const dev = !app.isPackaged && !process.env['APPIMAGE'];
  return { id, desktop: id + (dev ? '-dev' : '') + '.desktop', dev };
}

async function status(edition: Edition): Promise<AssociationStatus> {
  const platform = process.platform;
  const associated: string[] = [];
  if (platform === 'darwin') {
    const available = app.isPackaged && existsSync(macHelper);
    if (available) {
      for (const {ext} of FILE_TYPES) {
        try {
          await run(macHelper, ['--check',ext]);
          associated.push(ext);
        } catch { /* Otro visor o tipo no registrado. */ }
      }
    }
    return { platform, available, associated };
  }
  if (platform === 'linux') {
    const { desktop } = linuxIdentity(edition);
    try {
      for (const {ext,mime} of FILE_TYPES) {
        const {stdout} = await run('xdg-mime', ['query','default',mime]);
        if (stdout.trim() === desktop) associated.push(ext);
      }
      return { platform, available:true, associated };
    } catch { /* Sin xdg-mime, mostrar ayuda en lugar de registrar. */ }
  }
  return { platform, available:false, associated };
}

async function prepareLinux(edition: Edition) {
  const { id, desktop, dev } = linuxIdentity(edition);
  const base = process.env['XDG_DATA_HOME'] || join(homedir(), '.local', 'share');
  const apps = join(base, 'applications');
  const icons = join(base, 'icons', 'hicolor', '512x512', 'apps');
  const mime = join(base, 'mime');
  const image = process.env['APPIMAGE'];
  const file = join(apps, desktop);
  const name = edition === 'light' ? 'MsgEater Light' : 'MsgEater Full';
  await mkdir(apps, {recursive:true});
  await mkdir(icons, {recursive:true});
  await mkdir(join(mime, 'packages'), {recursive:true});
  // Conservar los metadatos de versión y el modo sin FUSE del instalador.
  let metadata = '';
  let options = '';
  if (image && existsSync(file)) {
    const lines = readFileSync(file,'utf8').split('\n');
    if (lines.some(line => line.startsWith('Exec="' + image + '" '))) {
      metadata = lines.filter(line => /^X-MsgEater-(Version|SHA256)=[a-f0-9.]+$/.test(line)).join('\n');
      if (lines.includes('Exec="' + image + '" --appimage-extract-and-run %f')) options = ' --appimage-extract-and-run';
    }
  }
  const command = dev ? `"${process.execPath}" "${app.getAppPath()}"` : `"${image || process.execPath}"`;
  if (/[\r\n]/.test(command)) throw new Error('Invalid application path');
  await writeFile(file, `[Desktop Entry]
Name=${name}${dev ? ' (dev)' : ''}
Exec=${command}${options} %f
Terminal=false
Type=Application
Icon=${id}
StartupWMClass=${id}
MimeType=${FILE_TYPES.map(t => t.mime).join(';')};
Categories=Office;
${metadata}
`);
  const custom = FILE_TYPES.filter(t => t.mime.startsWith('application/'));
  await writeFile(join(mime, 'packages', id + '.xml'), `<?xml version="1.0" encoding="UTF-8"?>
<mime-info xmlns="http://www.freedesktop.org/standards/shared-mime-info">
${custom.map(t => `<mime-type type="${t.mime}"><comment>${t.label}</comment><glob pattern="*.${t.ext}"/></mime-type>`).join('\n')}
</mime-info>`);
  const icon = join(app.getAppPath(), edition === 'light' ? 'icon.png' : 'build/icon.png');
  await copyFile(icon, join(icons, id + '.png')).catch(() => {});
  await run('update-mime-database',[mime]).catch(() => {});
  await run('update-desktop-database',[apps]).catch(() => {});
  return desktop;
}

export function registerAssociations(edition: Edition, trusted: (e: Electron.IpcMainInvokeEvent) => boolean) {
  ipcMain.handle('association-status', e => {
    if (!trusted(e)) throw new Error('Invalid sender');
    return status(edition);
  });
  ipcMain.handle('associate-types', async (e, selected: unknown) => {
    if (!trusted(e) || !Array.isArray(selected)) throw new Error('Invalid request');
    const types = FILE_TYPES.filter(t => selected.includes(t.ext));
    if (!types.length || types.length !== selected.length) throw new Error('Invalid file types');
    if (process.platform === 'linux') {
      const desktop = await prepareLinux(edition);
      for (const {mime} of types) await run('xdg-mime',['default',desktop,mime]).catch(() => {});
    } else if (process.platform === 'darwin' && app.isPackaged) {
      // Pedir cada cambio por separado. macOS puede solicitar confirmación.
      for (const {ext} of types) await run(macHelper,['--set',ext]).catch(() => {});
    }
    return status(edition);
  });
}

export async function fileTypesAssociated(): Promise<boolean> {
  if (process.platform !== 'linux') return true;
  const result = await status('full');
  return !result.available || result.associated.length === FILE_TYPES.length;
}
