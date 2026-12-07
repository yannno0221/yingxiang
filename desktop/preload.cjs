const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('__IS_DESKTOP__', true);
contextBridge.exposeInMainWorld('openAgentSkillSelection', (mode) => ipcRenderer.invoke('skills:open', mode));
