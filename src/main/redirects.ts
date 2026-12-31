import { app, ipcMain } from 'electron';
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
  ipcMain.handle('redirects:save', (e, data: unknown) => {
    if (!trusted(e) || !validRules(data)) return false;
    try {
      writeFileSync(path + '.tmp', JSON.stringify(data), { mode: 0o600 });
      renameSync(path + '.tmp', path);
      rules = data;
      return true;
    } catch { return false; }
  });
}
