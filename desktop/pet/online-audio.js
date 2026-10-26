let current = null;
export function stopOnlineAudio() {
  if (!current) return;
  current.audio.pause();
  current.audio.src = "";
  URL.revokeObjectURL(current.url);
  current = null;
}
export function receiveOnlineAudio(value, ack) {
  if (value.type === "audio-stop") {
    if (current?.id === value.id) stopOnlineAudio();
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
