const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('api', {
  savePdf: (bytes, suggestedName) => ipcRenderer.invoke('save-pdf', bytes, suggestedName)
});
