import { contextBridge, ipcRenderer } from 'electron';
import type { LightBridge, LightFile } from '@shared/light-links';

if (process.isMainFrame) {
  const api: LightBridge = {
    onFile(cb) {
      ipcRenderer.on('light:file', (_event, file: LightFile) => cb(file));
      ipcRenderer.send('light:ready');
    },
    image: url => ipcRenderer.invoke('light:image', url),
    cancelImages: () => ipcRenderer.send('light:cancel'),
    openExternal: url => ipcRenderer.invoke('light:external', url)
  };
  contextBridge.exposeInMainWorld('lightDesktop', api);
}
