const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
module.exports = async (
  { win, screen, executeAction, getState, interactionMenu, stateDir },
  check,
) => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const restore = process.argv.includes("--restore");
  if (restore)
    check("chosen pet size survives independent restart", () =>
      assert.equal(getState().sizePercent, 125),
    );
  executeAction("size-100");
  await wait(120);
  const cursor = screen.getCursorScreenPoint;
  let point = { x: 300, y: 250 };
  screen.getCursorScreenPoint = () => point;
  try {
    const before = win.getBounds();
    executeAction("drag-start");
    const samples = [];
    for (let i = 0; i < 120; i++) {
      point = { x: 300 + 20 + (i % 20), y: 250 + 20 + (i % 20) };
      executeAction("drag-move");
      samples.push(win.getBounds());
    }
    check("120 native drag moves never accumulate fractional DPI size", () =>
      assert.ok(
        samples.every(
          (b) => Math.abs(b.width - 260) <= 1 && Math.abs(b.height - 440) <= 1,
        ),
        JSON.stringify({ before, after: samples.at(-1) }),
      ),
    );
  } finally {
    executeAction("drag-end");
    screen.getCursorScreenPoint = cursor;
  }
  const sizes = interactionMenu().find(
    (item) => item.label === "桌宠大小",
  ).submenu;
  for (const scale of [75, 100, 125, 150]) {
    sizes.find((item) => item.label === `${scale}%`).click();
    await wait(150);
    check(`native size ${scale}% has matching window and page zoom`, () => {
      assert.equal(getState().sizePercent, scale);
      assert.ok(
        Math.abs(win.getBounds().width - Math.round((260 * scale) / 100)) <= 2,
      );
      assert.ok(
        Math.abs(win.getBounds().height - Math.round((440 * scale) / 100)) <= 2,
      );
      assert.equal(win.webContents.getZoomFactor(), scale / 100);
    });
    const fits = await win.webContents.executeJavaScript(
      'document.querySelector(".character").getBoundingClientRect().bottom <= document.querySelector("#inline-form").getBoundingClientRect().top && document.querySelector("#inline-form").getBoundingClientRect().bottom <= innerHeight && document.documentElement.scrollWidth <= innerWidth && !document.querySelector("section,nav")',
    );
    check(`size ${scale}% fits character without a control panel`, () =>
      assert.equal(fits, true),
    );
    fs.writeFileSync(
      path.join(stateDir, `size-${scale}.png`),
      (await win.webContents.capturePage()).toPNG(),
    );
  }
  executeAction("size-100");
};
