const SIZE = { width: 260, height: 440 };
function validPoint(value) {
  return (
    value &&
    Number.isFinite(value.x) &&
    Number.isFinite(value.y) &&
    Math.abs(value.x) < 1000000 &&
    Math.abs(value.y) < 1000000
  );
}
function parsePosition(text) {
  try {
    const value = JSON.parse(text);
    return value?.version === 1 && validPoint(value)
      ? { x: value.x, y: value.y }
      : null;
  } catch {
    return null;
  }
}
function placePet(saved, displays, primaryId, size = SIZE) {
  if (!displays.length) throw new Error("No displays");
  const primary = displays.find((d) => d.id === primaryId) || displays[0];
  const point = validPoint(saved)
    ? saved
    : {
        x: primary.workArea.x + primary.workArea.width - size.width - 16,
        y: primary.workArea.y + primary.workArea.height - size.height - 16,
      };
  const candidates = displays.map((d) => {
    const area = d.workArea;
    const width = Math.min(size.width, area.width);
    const height = Math.min(size.height, area.height);
    // Windows can round a native window extent up by a DIP at fractional scale.
    const insetX = area.width >= width + 4 ? 2 : 0;
    const insetY = area.height >= height + 4 ? 2 : 0;
    const x = Math.round(
      Math.max(
        area.x + insetX,
        Math.min(point.x, area.x + area.width - width - insetX),
      ),
    );
    const y = Math.round(
      Math.max(
        area.y + insetY,
        Math.min(point.y, area.y + area.height - height - insetY),
      ),
    );
    return {
      x,
      y,
      width,
      height,
      distance: (x - point.x) ** 2 + (y - point.y) ** 2,
    };
  });
  candidates.sort((a, b) => a.distance - b.distance);
  const { distance, ...bounds } = candidates[0];
  return bounds;
}
function serviceState(body) {
  return body?.status === "ok"
    ? body.systemReady === true
      ? "online"
      : "model-unavailable"
    : "offline";
}
function allowedAction(action) {
  return [
    "connect-speech",
    "disconnect-speech",
    "toggle-online-voice",
    "open-companion",
    "toggle-topmost",
    "size-up",
    "size-down",
    "hide",
    "quit",
    "open-system",
    "open-growth",
    "open-tasks",
    "open-achievements",
    "open-shop",
    "open-settings",
    "menu",
    "toggle-motion",
    "drag-start",
    "drag-move",
    "drag-end",
    "speak-click",
    "stop-speech",
    "cancel-speech",
    "toggle-voice",
    "toggle-reminders",
    "toggle-dnd",
    "connect-tasks",
    "disconnect-tasks",
    "speak-tasks",
    "activity-rest",
    "activity-awake",
    "activity-visible",
    "activity-hidden",
    "toggle-startup",
    "open-chat",
    "stop-chat",
    "size-75",
    "size-100",
    "size-125",
    "size-150",
  ].includes(action);
}
module.exports = { placePet, parsePosition, serviceState, allowedAction };
