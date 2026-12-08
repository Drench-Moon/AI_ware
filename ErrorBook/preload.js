const { contextBridge, ipcRenderer } = require('electron');
const path = require('path');
const { pathToFileURL } = require('url');

const DATA_DIR = process.env.MEB_DATA_DIR || 'D:\\MathErrorBook\\data';

function fileUrl(value) {
  if (!value) return '';
  if (/^file:\/\//i.test(value)) return value;
  if (/^data:/i.test(value)) return value;
  const abs = path.isAbsolute(value) ? value : path.join(DATA_DIR, value);
  return pathToFileURL(abs).href;
}

contextBridge.exposeInMainWorld('api', {
  platform: 'desktop',
  init: () => ipcRenderer.invoke('app:init'),
  save: (data, options) => ipcRenderer.invoke('data:save', data, options),
  saveSync: (data, options) => ipcRenderer.sendSync('data:save-sync', data, options),
  loadAccountCache: (username) => ipcRenderer.invoke('account:cache-load', username),
  serverInfo: () => ipcRenderer.invoke('sync:server-info'),
  onRemoteUpdate: (callback) => {
    const listener = (event, payload) => callback(payload);
    ipcRenderer.on('sync:remote-update', listener);
    return () => ipcRenderer.removeListener('sync:remote-update', listener);
  },
  adminStatus: () => ipcRenderer.invoke('admin:status'),
  adminSetup: (password) => ipcRenderer.invoke('admin:setup', password),
  adminLogin: (password) => ipcRenderer.invoke('admin:login', password),
  adminLock: () => ipcRenderer.invoke('admin:lock'),
  adminList: () => ipcRenderer.invoke('admin:list'),
  adminResetPassword: (payload) => ipcRenderer.invoke('admin:reset-password', payload),
  adminForceLogout: (username) => ipcRenderer.invoke('admin:force-logout', username),
  adminDelete: (username) => ipcRenderer.invoke('admin:delete', username),
  minimize: () => ipcRenderer.invoke('win:minimize'),
  maximize: () => ipcRenderer.invoke('win:maximize'),
  close: () => ipcRenderer.invoke('win:close'),
  setAcrylic: (enabled) => ipcRenderer.invoke('win:acrylic', enabled),
  onMaximized: (callback) => {
    ipcRenderer.on('win:maximized', (event, value) => callback(value));
  },
  pickImage: () => ipcRenderer.invoke('dialog:pick-image'),
  savePastedImage: (payload) => ipcRenderer.invoke('image:save-pasted', payload),
  ocrImage: (payload) => ipcRenderer.invoke('ocr:image', payload),
  aiStatus: () => ipcRenderer.invoke('ai:status'),
  recognizeHandwriting: (payload) => ipcRenderer.invoke('handwriting:recognize', payload),
  exportJson: (payload) => ipcRenderer.invoke('export:json', payload),
  exportMarkdown: (payload) => ipcRenderer.invoke('export:markdown', payload),
  exportPdf: (payload) => ipcRenderer.invoke('export:pdf', payload),
  exportPrint: (payload) => ipcRenderer.invoke('export:print', payload),
  backupNow: () => ipcRenderer.invoke('backup:now'),
  listBackups: () => ipcRenderer.invoke('backup:list'),
  restoreBackup: () => ipcRenderer.invoke('backup:restore'),
  openDataFolder: () => ipcRenderer.invoke('shell:data-folder'),
  openBackupFolder: () => ipcRenderer.invoke('shell:backup-folder'),
  version: () => ipcRenderer.invoke('app:version'),
  makeHtmlDoc: (payload) => ipcRenderer.invoke('app:html-doc', payload),
  fileUrl
});
