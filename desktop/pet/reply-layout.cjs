const { parseScale } = require("./size.cjs");
const clamp = (n, min, max) => Math.max(min, Math.min(n, max));
function placeReply(anchor, displays, percent = 100, length = 0) {
  if (!displays.length) throw Error("No displays");
  const center = {
    x: anchor.x + anchor.width / 2,
    y: anchor.y + anchor.height / 2,
  };
  const area = displays
    .map((d) => ({
      area: d.workArea,
      distance:
        (clamp(center.x, d.workArea.x, d.workArea.x + d.workArea.width) -
          center.x) **
          2 +
        (clamp(center.y, d.workArea.y, d.workArea.y + d.workArea.height) -
          center.y) **
          2,
    }))
    .sort((a, b) => a.distance - b.distance)[0].area;
  const scale = parseScale(percent) / 100,
    gap = Math.round(8 * scale),
    inset = 2;
  const width = Math.min(
    Math.round(300 * scale),
    Math.max(1, area.width - inset * 2),
  );
  const lines = Math.ceil(Math.min(Math.max(Number(length) || 0, 1), 240) / 20);
  const height = Math.min(
    Math.round((96 + lines * 18) * scale),
    Math.max(1, area.height - inset * 2),
  );
  const right = anchor.x + anchor.width + gap,
    left = anchor.x - width - gap;
  const side =
    right + width <= area.x + area.width - inset
      ? "right"
      : left >= area.x + inset
        ? "left"
        : center.x < area.x + area.width / 2
          ? "right"
          : "left";
  return {
    x: Math.round(
      clamp(
        side === "right" ? right : left,
        area.x + inset,
        area.x + area.width - width - inset,
      ),
    ),
    y: Math.round(
      clamp(
        anchor.y + Math.round(18 * scale),
        area.y + inset,
        area.y + area.height - height - inset,
      ),
    ),
    width,
    height,
    side,
  };
}
module.exports = { placeReply };
