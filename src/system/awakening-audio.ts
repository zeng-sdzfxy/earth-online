import type { TalentGrade } from "./talent.ts";
export type SoundCue =
  "start" | "gather" | "surge" | "suspend" | "failure" | TalentGrade;
export function synthesizeCue(
  context: BaseAudioContext,
  destination: AudioNode,
  cue: SoundCue,
  at = context.currentTime,
) {
  const sources: (OscillatorNode | AudioBufferSourceNode)[] = [];
  const tone = (
    from: number,
    to: number,
    length: number,
    amplitude: number,
    type: OscillatorType = "sine",
    delay = 0,
  ) => {
    const oscillator = context.createOscillator(),
      gain = context.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(from, at + delay);
    oscillator.frequency.exponentialRampToValueAtTime(
      Math.max(1, to),
      at + delay + length,
    );
    gain.gain.setValueAtTime(0.0001, at + delay);
    gain.gain.exponentialRampToValueAtTime(amplitude, at + delay + 0.06);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + delay + length);
    oscillator.connect(gain).connect(destination);
    oscillator.start(at + delay);
    oscillator.stop(at + delay + length + 0.02);
    oscillator.onended = () => {
      oscillator.disconnect();
      gain.disconnect();
    };
    sources.push(oscillator);
  };
  const wind = (length: number, amplitude: number, cutoff: number) => {
    const buffer = context.createBuffer(
      1,
      Math.ceil(length * context.sampleRate),
      context.sampleRate,
    );
    const data = buffer.getChannelData(0);
    let seed = 271828;
    for (let i = 0; i < data.length; i++) {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      data[i] = (seed / 4294967296) * 2 - 1;
    }
    const source = context.createBufferSource(),
      filter = context.createBiquadFilter(),
      gain = context.createGain();
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(cutoff, at);
    filter.frequency.exponentialRampToValueAtTime(
      Math.max(60, cutoff * 0.2),
      at + length,
    );
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(amplitude, at + 0.15);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
    source.buffer = buffer;
    source.connect(filter).connect(gain).connect(destination);
    source.start(at);
    source.stop(at + length);
    source.onended = () => {
      source.disconnect();
      filter.disconnect();
      gain.disconnect();
    };
    sources.push(source);
  };
  if (cue === "start") {
    tone(55, 38, 2, 0.25);
    tone(220, 330, 1.4, 0.055, "triangle");
  } else if (cue === "gather") {
    wind(2.1, 0.12, 1700);
    tone(110, 880, 2.3, 0.065, "triangle");
    for (let i = 0; i < 5; i++)
      tone(
        220 * Math.pow(2, i / 5),
        440 * Math.pow(2, i / 5),
        0.5,
        0.045,
        "sine",
        i * 0.23,
      );
  } else if (cue === "surge") {
    wind(1.6, 0.19, 3000);
    tone(46, 31, 2, 0.25);
    tone(330, 990, 1.8, 0.07, "triangle");
  } else if (cue === "suspend") {
    tone(880, 440, 1.1, 0.06);
    tone(56, 42, 1.2, 0.13);
  } else if (cue === "failure") {
    tone(165, 110, 0.5, 0.1);
  } else if (cue === "NONE") {
    tone(174.61, 174.61, 2, 0.12);
    tone(261.63, 261.63, 2.3, 0.08);
  } else {
    const strength = { D: 1, C: 1.12, B: 1.24, A: 1.4, S: 1.6 }[cue];
    wind(1.1, 0.11, 1100);
    tone(65.4, 32.7, 1.8, 0.23);
    [261.63, 329.63, 392, 523.25].forEach((frequency, index) => {
      tone(
        frequency,
        frequency,
        2.2 + strength,
        0.12 / strength,
        "sine",
        index * 0.07,
      );
      tone(
        frequency * 2,
        frequency * 2,
        1.5 + strength,
        0.035,
        "sine",
        index * 0.12,
      );
    });
    if (cue === "A" || cue === "S") tone(1046.5, 1569.75, 2.8, 0.04);
    if (cue === "S")
      for (let i = 0; i < 4; i++)
        tone(
          784 * Math.pow(2, i / 4),
          1568 * Math.pow(2, i / 4),
          1.3,
          0.028,
          "sine",
          0.45 + i * 0.13,
        );
  }
  return () =>
    sources.forEach((source) => {
      try {
        source.stop();
        source.disconnect();
      } catch {
        /* Already ended. */
      }
    });
}
export interface AwakeningAudio {
  cue: (cue: SoundCue) => void;
  setMuted: (muted: boolean) => void;
  setVolume: (volume: number) => void;
  close: () => void;
}
export function createAwakeningAudio(
  muted: boolean,
  volume: number,
): AwakeningAudio | null {
  try {
    if (typeof AudioContext === "undefined") return null;
    const context = new AudioContext();
    void context.resume().catch(() => {});
    const master = context.createGain(),
      limiter = context.createDynamicsCompressor();
    limiter.threshold.value = -12;
    limiter.knee.value = 12;
    limiter.ratio.value = 8;
    master.gain.value = muted ? 0 : volume * 0.55;
    master.connect(limiter).connect(context.destination);
    const stops: (() => void)[] = [];
    let closed = false,
      currentVolume = volume,
      currentMuted = muted;
    const update = () => {
      if (!closed)
        master.gain.setTargetAtTime(
          currentMuted ? 0 : currentVolume * 0.55,
          context.currentTime,
          0.03,
        );
    };
    return {
      cue: (cue) => {
        if (!closed) stops.push(synthesizeCue(context, master, cue));
      },
      setMuted: (muted) => {
        currentMuted = muted;
        void context.resume().catch(() => {});
        update();
      },
      setVolume: (volume) => {
        currentVolume = Math.max(0, Math.min(1, volume));
        update();
      },
      close: () => {
        if (closed) return;
        closed = true;
        stops.forEach((stop) => stop());
        master.disconnect();
        limiter.disconnect();
        void context.close().catch(() => {});
      },
    };
  } catch {
    return null;
  }
}
export function loadSoundPreference() {
  try {
    const value = JSON.parse(
      localStorage.getItem("earth-awakening-sound") ?? "{}",
    );
    return {
      muted: value.muted === true,
      volume:
        typeof value.volume === "number"
          ? Math.max(0, Math.min(1, value.volume))
          : 0.35,
    };
  } catch {
    return { muted: false, volume: 0.35 };
  }
}
export function saveSoundPreference(value: { muted: boolean; volume: number }) {
  try {
    localStorage.setItem("earth-awakening-sound", JSON.stringify(value));
  } catch {
    /* Preferences are optional. */
  }
}
