const HOUR = 3600000;
function localParts(now, timezone) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    hourCycle: "h23",
  }).formatToParts(now);
  const get = (type) => parts.find((p) => p.type === type).value;
  return {
    day: `${get("year")}-${get("month")}-${get("day")}`,
    hour: Number(get("hour")),
  };
}
function validateSnapshot(data) {
  if (
    !data ||
    typeof data !== "object" ||
    Object.keys(data).sort().join(",") !== "asOf,pending,timezone,today" ||
    !/^\d{4}-\d{2}-\d{2}$/.test(data.today) ||
    !Number.isFinite(Date.parse(data.asOf)) ||
    !Array.isArray(data.pending) ||
    data.pending.length > 500
  )
    throw new Error("Invalid task snapshot");
  localParts(Date.now(), data.timezone);
  const ids = new Set();
  for (const task of data.pending) {
    if (
      !task ||
      Object.keys(task).sort().join(",") !== "id,title" ||
      typeof task.id !== "string" ||
      !task.id ||
      task.id.length > 128 ||
      ids.has(task.id) ||
      typeof task.title !== "string" ||
      !task.title.trim() ||
      task.title.length > 160
    )
      throw new Error("Invalid task projection");
    ids.add(task.id);
  }
  return data;
}
function reminderText(task) {
  return `主人，您今天的「${task.title.replace(/[\u0000-\u001f\u007f]/g, " ")}」还没有完成。有空时可以继续，不着急。`.slice(
    0,
    240,
  );
}
class ReminderSchedule {
  constructor(now, history = {}) {
    this.lastAt =
      Number.isFinite(history.lastAt) && history.lastAt >= 0
        ? history.lastAt
        : 0;
    this.day =
      typeof history.day === "string" && /^\d{4}-\d{2}-\d{2}$/.test(history.day)
        ? history.day
        : "";
    this.ids = Array.isArray(history.ids)
      ? history.ids
          .filter((id) => typeof id === "string" && id.length <= 128)
          .slice(0, 500)
      : [];
    this.reset(now);
  }
  reset(now) {
    this.nextAt = Math.max(now + HOUR, this.lastAt + HOUR);
  }
  defer(now, delay = HOUR) {
    this.nextAt = Math.max(this.nextAt, now + delay);
  }
  ready(now, context) {
    if (
      !context.enabled ||
      !context.connected ||
      !context.visible ||
      context.resting ||
      context.dnd ||
      context.speaking ||
      now < this.nextAt
    )
      return false;
    try {
      const { hour } = localParts(now, context.timezone);
      return hour >= 8 && hour < 22;
    } catch {
      return false;
    }
  }
  pick(data, now) {
    const value = validateSnapshot(data),
      parts = localParts(now, value.timezone),
      age = now - Date.parse(value.asOf);
    if (
      parts.day !== value.today ||
      age > 60000 ||
      age < -2000 ||
      parts.hour < 8 ||
      parts.hour >= 22
    )
      return null;
    const ids = this.day === value.today ? this.ids : [];
    return value.pending.find((t) => !ids.includes(t.id)) ?? null;
  }
  mark(id, day, now) {
    if (this.day !== day) {
      this.day = day;
      this.ids = [];
    }
    if (!this.ids.includes(id)) this.ids.push(id);
    this.ids = this.ids.slice(-500);
    this.lastAt = now;
    this.nextAt = now + HOUR;
  }
  history() {
    return { lastAt: this.lastAt, day: this.day, ids: [...this.ids] };
  }
}
module.exports = {
  ReminderSchedule,
  HOUR,
  reminderText,
  validateSnapshot,
  localParts,
};
