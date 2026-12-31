import { app, BrowserWindow, ipcMain } from 'electron';
import { join } from 'node:path';
import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { validRules, type Rule } from '@shared/redirects';

let rules: Rule[] = [];
export const currentRules = () => rules;

export function registerRules(trusted: (e: Electron.IpcMainInvokeEvent) => boolean) {
  const path = join(app.getPath('userData'), 'redirects.json');
  if (existsSync(path)) {
    try {
      const data = JSON.parse(readFileSync(path, 'utf8'));
      if (validRules(data)) rules = data;
    } catch { /* Una configuración dañada no concede confianza. */ }
  }
  ipcMain.handle('redirects:get', e => trusted(e) ? rules : []);
  ipcMain.handle('redirects:save', (e, data: unknown, previous: unknown) => {
    if (!trusted(e) || !validRules(data)) return false;
    // Un borrador de otra ventana no debe restaurar permisos revocados.
    if (!validRules(previous) || JSON.stringify(previous) !== JSON.stringify(rules)) return false;
    try {
      writeFileSync(path + '.tmp', JSON.stringify(data), { mode: 0o600 });
      renameSync(path + '.tmp', path);
      rules = data;
    } catch { return false; }
    for (const win of BrowserWindow.getAllWindows()) {
      if (!win.isDestroyed() && win.webContents !== e.sender) {
        win.webContents.send('redirects:changed');
      }
    }
    return true;
  });
}
