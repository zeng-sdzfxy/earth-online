export function chooseChineseVoice(voices: SpeechSynthesisVoice[]) {
  const local = voices.filter(
    (v) => v.localService && /^zh(-|_)/i.test(v.lang),
  );
  return (
    local.find((v) => /huihui|xiaoxiao|yaoyao|female|女/i.test(v.name)) ??
    local[0]
  );
}
/** Third-party providers can implement this adapter; none are configured or called by default. */
export interface SpeechAdapter {
  say(id: string, text: string): boolean;
  stop(): void;
}
export class CompanionVoice implements SpeechAdapter {
  enabled = false;
  volume = 0.65;
  private seen = new Set<string>();
  constructor(
    private synth: SpeechSynthesis | undefined,
    private utterance: () => SpeechSynthesisUtterance = () =>
      new SpeechSynthesisUtterance(),
  ) {}
  say(id: string, text: string) {
    if (!this.enabled || !this.synth || this.seen.has(id)) return false;
    const voice = chooseChineseVoice(this.synth.getVoices());
    if (!voice) return false;
    this.seen.add(id);
    if (this.seen.size > 256)
      this.seen.delete(this.seen.values().next().value!);
    this.synth.cancel();
    const u = this.utterance();
    u.text = text.slice(0, 240);
    u.lang = "zh-CN";
    u.voice = voice;
    u.volume = Math.max(0, Math.min(1, this.volume));
    u.rate = 1.05;
    u.pitch = 1.12;
    try {
      this.synth.speak(u);
      return true;
    } catch {
      return false;
    }
  }
  stop() {
    this.synth?.cancel();
  }
}
export function clampCompanion(
  point: { x: number; y: number },
  width: number,
  height: number,
  petWidth: number,
  petHeight: number,
) {
  return {
    x: Math.max(8, Math.min(point.x, width - petWidth - 8)),
    y: Math.max(8, Math.min(point.y, height - petHeight - 8)),
  };
}
