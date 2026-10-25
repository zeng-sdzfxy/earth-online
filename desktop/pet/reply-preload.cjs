const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("petReply", {
  onReply: (handler) => {
    const listener = (_event, value) => {
      if (
        value &&
        typeof value.text === "string" &&
        value.text.length <= 240 &&
        ["left", "right"].includes(value.side)
      )
        handler(value);
    };
    ipcRenderer.on("pet:reply", listener);
    return () => ipcRenderer.removeListener("pet:reply", listener);
  },
});
