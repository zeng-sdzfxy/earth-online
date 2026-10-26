let current = null;
let sharedContext = null;
const FADE = 192; // 8 ms at 24 kHz: remove steps without changing the voice.
export function softenEdges(samples, first, last) {
  const count = Math.min(FADE, samples.length - 1);
  if (count < 1) {
    if (samples.length) samples[0] = 0;
    return;
  }
  for (let i = 0; i <= count; i++) {
    if (first) samples[i] *= i / count;
    if (last) samples[samples.length - 1 - i] *= i / count;
  }
}
export function stopOnlineAudio() {
  const old = current;
  if (!old) return;
  current = null;
  if (old.context) {
    for (const timer of old.timers) clearTimeout(timer);
    const now = old.context.currentTime;
    const gain = old.gain.gain;
    // Stop/replace must ramp before stopping nodes; closing a live device clicks.
    if (gain.cancelAndHoldAtTime) gain.cancelAndHoldAtTime(now);
    else {
      gain.cancelScheduledValues?.(now);
      gain.setValueAtTime?.(gain.value, now);
    }
    gain.linearRampToValueAtTime?.(0, now + 0.008);
    for (const source of old.sources) {
      try {
        source.stop(now + 0.01);
      } catch {}
    }
    setTimeout(() => old.gain.disconnect?.(), 15);
  } else {
    old.audio.pause();
    old.audio.src = "";
    URL.revokeObjectURL(old.url);
  }
}
export function shutdownOnlineAudio() {
  stopOnlineAudio();
  const context = sharedContext;
  sharedContext = null;
  if (context) void context.close().catch(() => {});
}
function sendPCM(entry, ack, event, index) {
  if (current !== entry) return;
  void ack(
    index === undefined
      ? { id: entry.id, event }
      : { id: entry.id, event, index },
  );
  if (event === "end" || event === "error") stopOnlineAudio();
}
function atAudioTime(entry, time, action) {
  const check = () => {
    if (current !== entry) return;
    if (entry.context.state === "running" && entry.context.currentTime >= time)
      action();
    else {
      const timer = setTimeout(check, 5);
      entry.timers.add(timer);
    }
  };
  const timer = setTimeout(
    check,
    Math.max(5, (time - entry.context.currentTime) * 1000),
  );
  entry.timers.add(timer);
}
function schedulePCM(entry, raw, ack, last = false) {
  if (!raw.length) return;
  const buffer = entry.context.createBuffer(1, raw.length / 2, 24000),
    samples = buffer.getChannelData(0);
  for (let i = 0; i < samples.length; i++) {
    const word = raw.charCodeAt(i * 2) | (raw.charCodeAt(i * 2 + 1) << 8);
    samples[i] = (word >= 32768 ? word - 65536 : word) / 32768;
  }
  softenEdges(samples, entry.first, last);
  entry.first = false;
  const source = entry.context.createBufferSource();
  source.buffer = buffer;
  source.connect(entry.gain);
  const start = Math.max(
    entry.context.currentTime + (entry.started ? 0.005 : 0.03),
    entry.next,
  );
  entry.next = start + buffer.duration;
  entry.sources.add(source);
  source.onended = () => {
    entry.sources.delete(source);
    if (entry.done && !entry.sources.size) sendPCM(entry, ack, "end");
  };
  source.start(start);
  if (!entry.startScheduled) {
    entry.startScheduled = true;
    atAudioTime(entry, start, () => {
      entry.started = true;
      sendPCM(entry, ack, "start");
    });
  }
  if (entry.mark !== null) {
    const index = entry.mark;
    entry.mark = null;
    atAudioTime(entry, start, () => sendPCM(entry, ack, "phrase", index));
  }
}
function flushTail(entry, ack) {
  if (entry.tail) {
    schedulePCM(entry, entry.tail, ack, true);
    entry.tail = "";
  }
  entry.first = true;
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
      if (!sharedContext || sharedContext.state === "closed")
        sharedContext = new AudioContext({ latencyHint: "interactive" });
      const context = sharedContext,
        gain = context.createGain();
      gain.gain.value = Math.max(0, Math.min(1, value.volume ?? 0.65));
      gain.connect(context.destination);
      current = {
        id: value.id,
        context,
        gain,
        sources: new Set(),
        timers: new Set(),
        next: 0,
        started: false,
        done: false,
        bytes: 0,
        queue: Promise.resolve(),
        tail: "",
        first: true,
        phrase: null,
        mark: null,
      };
    }
    const entry = current;
    entry.bytes += raw.length;
    if (entry.done || entry.bytes > 10 * 1024 * 1024) throw Error();
    entry.queue = entry.queue
      .then(async () => {
        if (current !== entry) return;
        if (entry.context.state !== "running") await entry.context.resume();
        if (current !== entry) return;
        if (
          Number.isSafeInteger(value.phrase) &&
          value.phrase !== entry.phrase
        ) {
          entry.phrase = value.phrase;
          entry.mark = value.phrase;
        }
        const data = entry.tail + raw;
        // Hold 8 ms until the next frame/end so only the real final edge fades.
        const cut = Math.max(0, data.length - FADE * 2);
        entry.tail = data.slice(cut);
        schedulePCM(entry, data.slice(0, cut), ack);
      })
      .catch(() => sendPCM(entry, ack, "error"));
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
  if (value.type === "audio-phrase-end" || value.type === "audio-done") {
    const entry = current;
    if (entry?.context && entry.id === value.id) {
      entry.queue = entry.queue
        .then(() => {
          if (current !== entry) return;
          flushTail(entry, ack);
          if (value.type === "audio-done") {
            entry.done = true;
            if (!entry.sources.size) sendPCM(entry, ack, "end");
          }
        })
        .catch(() => sendPCM(entry, ack, "error"));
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
window.addEventListener("beforeunload", shutdownOnlineAudio);
