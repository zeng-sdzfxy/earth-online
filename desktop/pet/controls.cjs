const routes = Object.freeze({
  "open-system": "dashboard",
  "open-growth": "growth",
  "open-tasks": "tasks",
  "open-achievements": "achievements",
  "open-shop": "rewards",
  "open-settings": "settings",
});
function actionURL(action) {
  if (action === "open-companion")
    return "http://127.0.0.1:3000/?companion=tasks#tasks";
  return Object.hasOwn(routes, action)
    ? `http://127.0.0.1:3000/#${routes[action]}`
    : null;
}
function parsePreferences(text) {
  try {
    const value = JSON.parse(text);
    if (value?.version !== 1 || typeof value.motionEnabled !== "boolean")
      return null;
    const result = { motionEnabled: value.motionEnabled };
    if ("sizePercent" in value)
      result.sizePercent = require("./size.cjs").parseScale(value.sizePercent);
    for (const key of [
      "voiceEnabled",
      "remindersEnabled",
      "dnd",
      "alwaysOnTop",
      "onlineVoice",
    ])
      if (key in value) {
        if (typeof value[key] !== "boolean") return null;
        result[key] = value[key];
      }
    if (value.reminderHistory && typeof value.reminderHistory === "object")
      result.reminderHistory = value.reminderHistory;
    return result;
  } catch {
    return null;
  }
}
function point(value) {
  return value && Number.isFinite(value.x) && Number.isFinite(value.y);
}
class DragSession {
  begin(bounds, cursor, now) {
    if (!point(bounds) || !point(cursor)) throw new Error("Invalid drag point");
    this.active = {
      bounds: { x: bounds.x, y: bounds.y },
      cursor: { ...cursor },
      started: now,
      moved: false,
    };
  }
  update(cursor, now) {
    const session = this.active;
    if (!session || !point(cursor)) return null;
    if (now - session.started > 30000) {
      this.active = null;
      return null;
    }
    const dx = cursor.x - session.cursor.x,
      dy = cursor.y - session.cursor.y;
    if (!session.moved && Math.hypot(dx, dy) < 6) return null;
    session.moved = true;
    return {
      x: Math.round(session.bounds.x + dx),
      y: Math.round(session.bounds.y + dy),
    };
  }
  end() {
    const moved = this.active?.moved === true;
    this.active = null;
    return moved;
  }
}
module.exports = { DragSession, parsePreferences, actionURL };
