const { contextBridge } = require('electron');

contextBridge.exposeInMainWorld('__IS_DESKTOP__', true);
