let current = null;
export function stopOnlineAudio() {
  if (!current) return;
  const old = current;
  current = null;
  if (old.context) {
    clearTimeout(old.timer);
    for (const source of old.sources) {
      try {
        source.stop();
      } catch {}
    }
    void old.context.close().catch(() => {});
  } else {
    old.audio.pause();
    old.audio.src = "";
    URL.revokeObjectURL(old.url);
  }
}
function receivePCM(value, ack) {
  try {
    if (
      typeof value.data !== "string" ||
      value.data.length > 128 * 1024 ||
      !/^[A-Za-z0-9+/]+={0,2}$/.test(value.data)
    )
      throw Error();
    const raw = atob(value.data);
    if (!raw.length || raw.length % 2) throw Error();
    if (!current?.context || current.id !== value.id) {
      stopOnlineAudio();
      const context = new AudioContext({ latencyHint: "interactive" });
      const gain = context.createGain();
      gain.gain.value = Math.max(0, Math.min(1, value.volume ?? 0.65));
      gain.connect(context.destination);
      current = {
        id: value.id,
        context,
        gain,
        sources: new Set(),
        next: 0,
        started: false,
        done: false,
        bytes: 0,
        queue: Promise.resolve(),
      };
    }
    const entry = current;
    entry.bytes += raw.length;
    if (entry.done || entry.bytes > 10 * 1024 * 1024) throw Error();
    const send = (event) => {
      if (current !== entry) return;
      void ack({ id: entry.id, event });
      if (event !== "start") stopOnlineAudio();
    };
    entry.queue = entry.queue
      .then(async () => {
        if (current !== entry) return;
        if (entry.context.state !== "running") await entry.context.resume();
        if (current !== entry) return;
        const buffer = entry.context.createBuffer(1, raw.length / 2, 24000);
        const samples = buffer.getChannelData(0);
        for (let i = 0; i < samples.length; i++) {
          const word = raw.charCodeAt(i * 2) | (raw.charCodeAt(i * 2 + 1) << 8);
          samples[i] = (word >= 32768 ? word - 65536 : word) / 32768;
        }
        const source = entry.context.createBufferSource();
        source.buffer = buffer;
        source.connect(entry.gain);
        const start = Math.max(entry.context.currentTime + 0.03, entry.next);
        entry.next = start + buffer.duration;
        entry.sources.add(source);
        source.onended = () => {
          entry.sources.delete(source);
          if (entry.done && !entry.sources.size) send("end");
        };
        source.start(start);
        if (!entry.startScheduled) {
          entry.startScheduled = true;
          const checkStart = () => {
            if (current !== entry) return;
            if (
              entry.context.state === "running" &&
              entry.context.currentTime >= start
            ) {
              entry.started = true;
              send("start");
            } else entry.timer = setTimeout(checkStart, 10);
          };
          entry.timer = setTimeout(checkStart, 30);
        }
      })
      .catch(() => send("error"));
  } catch {
    stopOnlineAudio();
    void ack({ id: value.id, event: "error" });
  }
}
export function receiveOnlineAudio(value, ack) {
  if (value.type === "audio-stop") {
    if (current?.id === value.id) stopOnlineAudio();
    return;
  }
  if (value.type === "audio-pcm") {
    receivePCM(value, ack);
    return;
  }
  if (value.type === "audio-done") {
    const entry = current;
    if (entry?.context && entry.id === value.id) {
      void entry.queue.then(() => {
        if (current !== entry) return;
        entry.done = true;
        if (!entry.sources.size) {
          void ack({ id: entry.id, event: "end" });
          stopOnlineAudio();
        }
      });
    }
    return;
  }
  if (
    value.type !== "audio" ||
    !["audio/wav", "audio/mpeg"].includes(value.mime) ||
    typeof value.data !== "string" ||
    value.data.length > 14 * 1024 * 1024
  )
    return;
  stopOnlineAudio();
  let raw;
  try {
    raw = atob(value.data);
  } catch {
    void ack({ id: value.id, event: "error" });
    return;
  }
  const bytes = Uint8Array.from(raw, (c) => c.charCodeAt(0)),
    url = URL.createObjectURL(new Blob([bytes], { type: value.mime })),
    audio = new Audio(url),
    entry = { id: value.id, url, audio };
  current = entry;
  audio.volume = Math.max(0, Math.min(1, value.volume ?? 0.65));
  const send = (event) => {
    if (current !== entry) return;
    void ack({ id: value.id, event });
    if (event !== "start") stopOnlineAudio();
  };
  audio.onplay = () => send("start");
  audio.onended = () => send("end");
  audio.onerror = () => send("error");
  void audio.play().catch(() => send("error"));
}
document.addEventListener("visibilitychange", () => {
  if (document.hidden) stopOnlineAudio();
});
window.addEventListener("beforeunload", stopOnlineAudio);
