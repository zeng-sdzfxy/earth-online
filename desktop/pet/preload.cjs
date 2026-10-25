const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("pet", {
  act: (action) => ipcRenderer.invoke("pet:action", action),
  status: () => ipcRenderer.invoke("pet:status"),
  onStatus: (handler) => {
    const listener = (_event, state) => handler(state);
    ipcRenderer.on("pet:state", listener);
    return () => ipcRenderer.removeListener("pet:state", listener);
  },
  onCommand: (handler) => {
    const listener = (_event, command) => {
      if (["greet", "rest", "wake"].includes(command)) handler(command);
    };
    ipcRenderer.on("pet:command", listener);
    return () => ipcRenderer.removeListener("pet:command", listener);
  },
});
