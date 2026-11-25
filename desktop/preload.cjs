const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('__IS_DESKTOP__', true);
contextBridge.exposeInMainWorld('desktopWindow', {
  setTheme: (themeMode) => ipcRenderer.invoke('desktop-window:set-theme', themeMode),
});
