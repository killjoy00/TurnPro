const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('turnProCareerSave', {
  read: () => ipcRenderer.sendSync('career-save:read'),
  write: json => ipcRenderer.sendSync('career-save:write', json),
})
