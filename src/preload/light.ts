import { contextBridge, ipcRenderer } from 'electron';
import type { LightBridge, LightFile } from '@shared/light-links';

if (process.isMainFrame) {
  const api: LightBridge = {
    associationStatus: () => ipcRenderer.invoke('association-status'),
    associateTypes: exts => ipcRenderer.invoke('associate-types', exts),
    onAssociate: cb => { ipcRenderer.on('light:associate', () => cb()); },
    getRules: () => ipcRenderer.invoke('redirects:get'),
    saveRules: (rules, previous) => ipcRenderer.invoke('redirects:save', rules, previous),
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
