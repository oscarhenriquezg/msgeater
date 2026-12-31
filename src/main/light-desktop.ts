import { app, BrowserWindow, dialog, ipcMain, Menu, session, shell } from 'electron';
import { basename, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { open } from 'node:fs/promises';
import { registerAssociations } from './associate';
import { registerRules } from './redirects';
import { fileArgument } from './light-file';
import { fetchImage } from './remote-images';
import { webUrl } from '@shared/light-links';

const extensions = ['msg', 'eml', 'emlx'];
const entry = join(__dirname, 'viewer.html');
const viewerUrl = pathToFileURL(entry).href;
let win: BrowserWindow | null = null;
let ready = false;
let pending = '';
let generation = 0;
let images = new AbortController();
const maxFile = 50 * 1024 * 1024;

function trusted(event: Electron.IpcMainEvent | Electron.IpcMainInvokeEvent): boolean {
  return !!win && !win.isDestroyed() && event.sender === win.webContents &&
    event.senderFrame === win.webContents.mainFrame && event.senderFrame.url === viewerUrl;
}

async function showFile(path: string): Promise<void> {
  if (!ready || !win) { pending = path; return; }
  const id = ++generation;
  try {
    const fd = await open(path, 'r');
    try {
      const info = await fd.stat();
      if (!info.isFile() || info.size > maxFile) throw new Error('Invalid file');
      const bytes = new Uint8Array(info.size);
      let offset = 0;
      while (offset < bytes.length) {
        const { bytesRead } = await fd.read(bytes, offset, bytes.length - offset, offset);
        if (!bytesRead) throw new Error('Truncated file');
        offset += bytesRead;
      }
      if (id === generation && win && !win.isDestroyed()) {
        win.webContents.send('light:file', { name: basename(path), bytes });
      }
    } finally { await fd.close(); }
  } catch {
    if (id === generation && win && !win.isDestroyed()) win.webContents.send('light:file', null);
  }
}

function fromArgs(args: string[], cwd: string): void {
  const file = fileArgument(args.slice(1), cwd);
  if (file) void showFile(file);
}

async function choose(): Promise<void> {
  if (!win) return;
  const r = await dialog.showOpenDialog(win, {properties:['openFile'], filters:[{name:'MSG, EML, EMLX', extensions}]});
  if (!r.canceled && r.filePaths[0]) await showFile(r.filePaths[0]);
}

function launch(): void {
  if (process.platform === 'linux') app.disableHardwareAcceleration();
  app.commandLine.appendSwitch('password-store', 'basic');
  app.on('open-file', (event, file) => { event.preventDefault(); void showFile(file); });
  fromArgs(process.argv, process.cwd());
  app.on('second-instance', (_, argv, cwd) => {
    if (win?.isMinimized()) win.restore();
    win?.focus();
    fromArgs(argv, cwd);
  });
  app.on('window-all-closed', () => app.quit());

  void app.whenReady().then(() => {
    registerRules(trusted);
    registerAssociations('light', trusted);
    const local = session.fromPartition('light-session');
    local.setPermissionRequestHandler((_contents, _permission, cb) => cb(false));
    local.setPermissionCheckHandler(() => false);
    local.on('will-download', event => event.preventDefault());
    local.webRequest.onBeforeRequest((details, cb) => {
      const allowed = details.url === viewerUrl || /^(data:|about:|blob:)/.test(details.url);
      cb({cancel: !allowed});
    });
    win = new BrowserWindow({
      width: 1080, height: 790, minWidth: 540, minHeight: 450,
      title: 'MsgEater Light', icon: join(__dirname, 'icon.png'),
      webPreferences: {
        session: local, preload: join(__dirname, 'preload.cjs'), sandbox: true,
        contextIsolation: true, nodeIntegration: false, webviewTag: false, navigateOnDragDrop: false
      }
    });
    win.webContents.setWindowOpenHandler(() => ({action:'deny'}));
    win.webContents.on('will-navigate', event => event.preventDefault());
    win.webContents.on('will-attach-webview', event => event.preventDefault());
    win.on('closed', () => { images.abort(); win = null; });
    const es = app.getLocale().startsWith('es');
    Menu.setApplicationMenu(Menu.buildFromTemplate([
      ...(process.platform === 'darwin' ? [{role:'appMenu' as const}] : []),
      {label: es ? 'Archivo' : 'File', submenu:[
        {label:es ? 'Abrir correo…' : 'Open message…', accelerator:'CmdOrCtrl+O', click:()=>void choose()},
        {label:es ? 'Asociar tipos de archivo…' : 'Associate file types…',
          click:() => win?.webContents.send('light:associate')},
        {role:'close'}
      ]},
      {role:'editMenu'}, {label: es ? 'Ver' : 'View', submenu:[{role:'zoomIn'},{role:'zoomOut'},{role:'resetZoom'}]}
    ]));
    ipcMain.on('light:ready', event => {
      if (!trusted(event)) return;
      ready = true;
      if (pending) { void showFile(pending); pending = ''; }
    });
    ipcMain.on('light:cancel', event => {
      if (trusted(event)) { images.abort(); images = new AbortController(); }
    });
    ipcMain.handle('light:image', async (event, raw: string) => {
      if (!trusted(event)) return null;
      const signal = images.signal;
      const result = await fetchImage(raw, signal);
      return result.ok && !signal.aborted ? result.dataUri : null;
    });
    ipcMain.handle('light:external', async (event, raw: string) => {
      const url = webUrl(raw);
      if (!trusted(event) || !url) return false;
      try { await shell.openExternal(url.href); return true; }
      catch { return false; }
    });
    void win.loadFile(entry);
  });
}

if (app.requestSingleInstanceLock()) launch();
else app.quit();
