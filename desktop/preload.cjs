const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('__IS_DESKTOP__', true);
contextBridge.exposeInMainWorld('openAgentSkillSelection', (mode) => ipcRenderer.invoke('skills:open', mode));
contextBridge.exposeInMainWorld('desktopNetFetch', (payload) => ipcRenderer.invoke('net:fetch', payload));
contextBridge.exposeInMainWorld('desktopNetFetchStream', (payload) => ipcRenderer.invoke('net:fetch-stream', payload));
contextBridge.exposeInMainWorld('onDesktopNetStreamEvent', (listener) => {
  const wrapped = (_event, payload) => listener(payload);
  ipcRenderer.on('net:stream-event', wrapped);
  return () => ipcRenderer.removeListener('net:stream-event', wrapped);
});
contextBridge.exposeInMainWorld('desktopNetAbort', (requestId) => ipcRenderer.invoke('net:abort', requestId));
contextBridge.exposeInMainWorld('desktopWindow', {
  setTheme: (themeMode) => ipcRenderer.invoke('window:set-theme', themeMode),
  minimize: () => ipcRenderer.invoke('window:minimize'),
  toggleMaximize: () => ipcRenderer.invoke('window:toggle-maximize'),
  isMaximized: () => ipcRenderer.invoke('window:is-maximized'),
  close: () => ipcRenderer.invoke('window:close'),
  downloadAndInstallUpdate: (payload) => ipcRenderer.invoke('update:download-and-install', payload),
  onUpdateDownloadProgress: (listener) => {
    const wrapped = (_event, progress) => listener(progress);
    ipcRenderer.on('update:download-progress', wrapped);
    return () => ipcRenderer.removeListener('update:download-progress', wrapped);
  },
  onMaximizeChange: (listener) => {
    const wrapped = (_event, maximized) => listener(Boolean(maximized));
    ipcRenderer.on('window:maximized-changed', wrapped);
    return () => ipcRenderer.removeListener('window:maximized-changed', wrapped);
  },
});
