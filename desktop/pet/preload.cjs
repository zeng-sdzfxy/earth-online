const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("pet", {
  act: (action) => ipcRenderer.invoke("pet:action", action),
  status: () => ipcRenderer.invoke("pet:status"),
});
