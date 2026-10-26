const {
  ReminderSchedule,
  reminderText,
  validateSnapshot,
  localParts,
} = require("./reminders.cjs");
function defaultPreferences() {
  return {
    motionEnabled: true,
    sizePercent: 100,
    alwaysOnTop: true,
    voiceEnabled: true,
    onlineVoice: true,
    remindersEnabled: true,
    dnd: false,
    reminderHistory: { lastAt: 0, day: "", ids: [] },
  };
}
class Companion {
  constructor(options) {
    this.bridge = options.bridge;
    this.speech = options.speech;
    this.preferences = options.preferences;
    this.clock = options.clock ?? Date.now;
    this.save = options.save;
    this.schedule = new ReminderSchedule(
      this.clock(),
      this.preferences.reminderHistory,
    );
    this.epoch = 0;
    this.visible = true;
    this.resting = false;
    this.online = true;
    this.suspended = false;
    this.busy = false;
    this.writeFailed = false;
    this.clickIndex = 0;
  }
  reset() {
    this.epoch++;
    this.schedule.reset(this.clock());
  }
  persist() {
    this.preferences.reminderHistory = this.schedule.history();
    this.writeFailed = this.save(this.preferences) === false;
    return !this.writeFailed;
  }
  setFlag(key, value) {
    if (
      !["motionEnabled", "voiceEnabled", "remindersEnabled", "dnd"].includes(
        key,
      ) ||
      typeof value !== "boolean"
    )
      throw Error("Invalid pet preference");
    this.preferences[key] = value;
    this.reset();
    if (key === "voiceEnabled" && !value) this.speech.stop();
    if ((key === "remindersEnabled" && !value) || (key === "dnd" && value))
      this.speech.stop(true);
    return this.persist();
  }
  activity(change) {
    let changed = false;
    for (const key of ["visible", "resting", "online", "suspended"])
      if (typeof change[key] === "boolean" && this[key] !== change[key]) {
        this[key] = change[key];
        changed = true;
      }
    if (!changed) return;
    this.reset();
    if (!this.visible || this.resting || this.suspended) this.speech.stop(true);
  }
  context() {
    return {
      enabled:
        this.preferences.remindersEnabled &&
        this.online &&
        !this.suspended &&
        !this.writeFailed,
      connected: this.bridge.connected,
      visible: this.visible,
      resting: this.resting,
      dnd: this.preferences.dnd,
      speaking: this.speech.busy,
      timezone: this.bridge.timezone,
    };
  }
  click() {
    const lines = [
      "叮～宿主，我在呢。今天想先做哪件小事呀？",
      "宿主，累了就歇一会儿吧。慢慢来，我陪着你。",
      "宿主，今天也有新的可能呀！按自己的节奏，向前走一点就好。",
      "叮～宿主，准备好了吗？要不要先从十分钟的小行动开始呀？",
    ];
    return this.speech.say(
      lines[this.clickIndex++ % lines.length],
      this.preferences.voiceEnabled,
      "greeting",
    );
  }
  async tick() {
    if (this.busy) return;
    const now = this.clock();
    if (!this.schedule.ready(now, this.context())) return;
    this.busy = true;
    const epoch = this.epoch;
    try {
      const snapshot = await this.bridge.read();
      if (
        epoch !== this.epoch ||
        !this.schedule.ready(this.clock(), {
          ...this.context(),
          timezone: snapshot.timezone,
        })
      )
        return;
      const task = this.schedule.pick(snapshot, this.clock());
      if (!task) {
        this.schedule.defer(this.clock());
        return;
      }
      this.schedule.mark(task.id, snapshot.today, this.clock());
      if (!this.persist()) return;
      this.speech.say(
        reminderText(task),
        this.preferences.voiceEnabled,
        "task",
      );
    } catch {
      this.schedule.defer(this.clock(), 60000);
    } finally {
      this.busy = false;
    }
  }
  async readNow() {
    if (!this.bridge.connected) throw Error("请先连接今日任务");
    const epoch = this.epoch,
      snapshot = validateSnapshot(await this.bridge.read());
    if (epoch !== this.epoch || !this.bridge.connected) return;
    if (
      localParts(this.clock(), snapshot.timezone).day !== snapshot.today ||
      Math.abs(this.clock() - Date.parse(snapshot.asOf)) > 60000
    )
      throw Error("今日任务已过时，请重试");
    const task = snapshot.pending[0];
    if (task) {
      this.schedule.mark(task.id, snapshot.today, this.clock());
      this.persist();
    }
    this.speech.say(
      task ? reminderText(task) : "主人，今天没有查到未完成的已安排任务。",
      this.preferences.voiceEnabled,
      "task",
    );
  }
}
module.exports = { Companion, defaultPreferences };
