import { clipboard, contextBridge, ipcRenderer, webUtils } from 'electron';
import type {
  AttachmentSaveRequest,
  ExportRequest,
  LoadResult,
  MsgEaterApi
} from '@shared/types';

/**
 * Única superficie expuesta al renderer (§7.3): contextBridge con el
 * contrato tipado MsgEaterApi. Sin acceso a Node en el renderer.
 */

const api: MsgEaterApi & { openDroppedFile(file: File): Promise<LoadResult> } = {
  getRules: () => ipcRenderer.invoke('redirects:get'),
  saveRules: (rules, previous) => ipcRenderer.invoke('redirects:save', rules, previous),
  onRulesChanged: cb => { ipcRenderer.on('redirects:changed', () => cb()); },
  refreshSignals: () => ipcRenderer.invoke('redirects:signals'),
  selectBatch: folder => ipcRenderer.invoke('review:select', folder),
  nextBatch: () => ipcRenderer.invoke('review:next'),
  stopBatch: () => ipcRenderer.invoke('review:stop'),
  clearBatch: () => ipcRenderer.invoke('review:clear'),
  openBatch: index => ipcRenderer.invoke('review:open', index),
  saveBatch: () => ipcRenderer.invoke('review:save'),
  openFileDialog: () => ipcRenderer.invoke('dialog:open'),
  openPath: (path) => ipcRenderer.invoke('open-path', path),
  openEmbedded: (attachmentId) => ipcRenderer.invoke('open-embedded', attachmentId),
  saveAttachments: (req: AttachmentSaveRequest) => ipcRenderer.invoke('attachments:save', req),
  exportDocument: (req: ExportRequest) => ipcRenderer.invoke('export', req),
  showInFolder: (path) => ipcRenderer.send('show-in-folder', path),
  onDocumentLoaded: (cb) => {
    ipcRenderer.on('document-loaded', (_event, result: LoadResult) => cb(result));
  },
  onMenuAction: (cb) => {
    ipcRenderer.on('menu-action', (_event, action) => cb(action));
  },
  copyText: (text) => clipboard.writeText(text),
  loadRemoteImage: (url) => ipcRenderer.invoke('load-remote-image', url),
  saveAs: (includeSourcePath) => ipcRenderer.invoke('save-as', includeSourcePath),
  clearDocument: () => ipcRenderer.invoke('clear-document'),
  viewSource: () => ipcRenderer.send('view-source'),
  getAppInfo: () => ipcRenderer.invoke('get-app-info'),
  associationStatus: () => ipcRenderer.invoke('association-status'),
  associateTypes: exts => ipcRenderer.invoke('associate-types', exts),
  checkAssociation: () => ipcRenderer.invoke('check-association'),
  dismissAssociationOffer: () => ipcRenderer.send('dismiss-association-offer'),
  openExternal: (url) => ipcRenderer.send('open-external', url),
  printDocument: () => ipcRenderer.invoke('print'),
  showAttachmentMenu: (attachmentId) => ipcRenderer.send('attachment-menu', attachmentId),
  startAttachmentDrag: (attachmentId) => ipcRenderer.send('attachment-drag', attachmentId),
  onToast: (cb) => {
    ipcRenderer.on('toast', (_event, t) => cb(t));
  },
  getLocale: () => ipcRenderer.invoke('get-locale'),
  getCurrentDocument: () => ipcRenderer.invoke('get-current-document'),
  attachmentHashes: () => ipcRenderer.invoke('attachments:hashes'),
  messageIocs: () => ipcRenderer.invoke('message:iocs'),
  messageRoute: () => ipcRenderer.invoke('message:route'),
  // FR-02b: el renderer no conoce rutas; webUtils las resuelve en el preload.
  openDroppedFile: (file: File) => {
    const path = webUtils.getPathForFile(file);
    return ipcRenderer.invoke('open-path', path);
  }
};

contextBridge.exposeInMainWorld('msgEater', api);
