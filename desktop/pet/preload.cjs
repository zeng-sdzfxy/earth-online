const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("pet", {
  inline: (action, payload) =>
    ["state", "connect", "send", "stop", "stop-voice"].includes(action)
      ? ipcRenderer
          .invoke("pet:inline-chat", action, payload)
          .catch((error) => {
            throw Error(
              String(error.message).replace(
                /^Error invoking remote method 'pet:inline-chat': (?:Error: )?/,
                "",
              ),
            );
          })
      : Promise.reject(Error("Forbidden inline action")),
  onChat: (handler) => {
    const listener = (_event, value) => {
      if (value && ["delta", "connection", "generation"].includes(value.type))
        handler(value);
    };
    ipcRenderer.on("pet:chat-event", listener);
    return () => ipcRenderer.removeListener("pet:chat-event", listener);
  },
  audioAck: (value) => ipcRenderer.invoke("pet:audio-ack", value),
  act: (action) => ipcRenderer.invoke("pet:action", action),
  status: () => ipcRenderer.invoke("pet:status"),
  onStatus: (handler) => {
    const listener = (_event, state) => handler(state);
    ipcRenderer.on("pet:state", listener);
    return () => ipcRenderer.removeListener("pet:state", listener);
  },
  onCommand: (handler) => {
    const listener = (_event, command) => {
      if (
        ["greet", "rest", "wake", "nod", "tilt", "stretch", "happy"].includes(
          command,
        )
      )
        handler(command);
    };
    ipcRenderer.on("pet:command", listener);
    return () => ipcRenderer.removeListener("pet:command", listener);
  },
  onSpeech: (handler) => {
    const listener = (_event, value) => {
      if (
        value &&
        [
          "text",
          "start",
          "end",
          "clear",
          "audio",
          "audio-stop",
          "audio-pcm",
          "audio-done",
          "audio-phrase-end",
          "phrase",
        ].includes(value.type) &&
        Number.isSafeInteger(value.id)
      )
        handler(value);
    };
    ipcRenderer.on("pet:speech", listener);
    return () => ipcRenderer.removeListener("pet:speech", listener);
  },
});
