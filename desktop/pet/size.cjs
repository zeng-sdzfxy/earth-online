const SCALES = Object.freeze([75, 100, 125, 150]);
function parseScale(value) {
  return SCALES.includes(value) ? value : 100;
}
function sizeForScale(value) {
  const scale = parseScale(value) / 100;
  return { width: Math.round(260 * scale), height: Math.round(440 * scale) };
}
function movePet(win, point, size) {
  // setPosition reuses rounded getBounds dimensions on Windows fractional DPI.
  // Always supply the canonical size, never feed native rounding back into it.
  win.setBounds({
    x: point.x,
    y: point.y,
    width: size.width,
    height: size.height,
  });
}
function stepScale(value, direction) {
  return SCALES[
    Math.max(
      0,
      Math.min(
        SCALES.length - 1,
        SCALES.indexOf(parseScale(value)) + (direction > 0 ? 1 : -1),
      ),
    )
  ];
}
module.exports = { SCALES, parseScale, sizeForScale, movePet, stepScale };
