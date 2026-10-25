const { contextBridge, ipcRenderer } = require("electron");
const actions = [
  "state",
  "connect",
  "disconnect",
  "send",
  "stop",
  "stop-voice",
  "history",
  "archives",
  "tone",
  "archive",
];
contextBridge.exposeInMainWorld("petChat", {
  act: (action, payload) =>
    actions.includes(action)
      ? ipcRenderer.invoke("pet:chat", action, payload).catch((error) => {
          throw Error(
            String(error.message).replace(
              /^Error invoking remote method 'pet:chat': (?:Error: )?/,
              "",
            ),
          );
        })
      : Promise.reject(Error("Forbidden chat action")),
  onEvent: (handler) => {
    const listener = (_event, value) => {
      if (value && ["delta", "connection", "generation"].includes(value.type))
        handler(value);
    };
    ipcRenderer.on("pet:chat-event", listener);
    return () => ipcRenderer.removeListener("pet:chat-event", listener);
  },
});
