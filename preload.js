const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('radarAPI', {
  loadDefaultSpreadsheet: () => ipcRenderer.invoke('load-default-spreadsheet'),
  openFileDialog: () => ipcRenderer.invoke('open-file-dialog')
});
