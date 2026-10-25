import { PetInteraction } from "./interaction.js";
const character = document.querySelector(".character");
const image = document.querySelector(".character-image");
const reaction = document.querySelector("#reaction");
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
const pet = new PetInteraction(performance.now());
const sources = {
  idle: "assets/white-dragon-v1.png",
  blink: "assets/white-dragon-blink-v1.png",
  wave: "assets/white-dragon-wave-v1.png",
};
const loaded = new Set(["idle"]);
let timer,
  pointer,
  motionEnabled = true;
const labels = {
  online: "主系统在线 · 互动可用",
  "model-unavailable": "主系统在线 · AI 暂不可用",
  offline: "主系统离线 · 仍可互动",
};
function failure() {
  reaction.textContent = "操作失败，请通过托盘重试。";
}
function render() {
  const view = pet.view();
  character.dataset.state = view.state;
  character.dataset.motion = String(view.animate);
  const frame = loaded.has(view.frame) ? view.frame : "idle";
  if (image.getAttribute("src") !== sources[frame]) image.src = sources[frame];
  const reply =
    character.dataset.assetError === "true"
      ? `${view.reply}（部分动作素材未加载）`
      : view.reply;
  if (reaction.textContent !== reply) reaction.textContent = reply;
}
function schedule() {
  clearTimeout(timer);
  const delay = pet.nextDelay(performance.now());
  if (delay !== null)
    timer = setTimeout(
      () => {
        pet.tick(performance.now());
        render();
        schedule();
      },
      Math.max(16, delay),
    );
}
function command(action) {
  pet.command(action, performance.now());
  render();
  schedule();
}
function applyState(state) {
  document.querySelector("#connection").textContent =
    labels[state.connection] || labels.offline;
  document.querySelector("#position").textContent = state.positionError
    ? "位置未保存，请检查目录权限"
    : state.preferencesError
      ? "动画偏好未保存，请检查目录权限"
      : !state.motionEnabled
        ? "动画已暂停 · 点击仍可回应"
        : reduced.matches
          ? "遵循系统减少动画设置"
          : "左键互动 · 拖动移动 · 右键菜单";
  if (motionEnabled !== state.motionEnabled) {
    motionEnabled = state.motionEnabled;
    pet.configure({ motionEnabled }, performance.now());
    render();
    schedule();
  }
}
window.pet.onStatus(applyState);
window.pet.onCommand(command);
window.pet.status().then(applyState).catch(failure);
pet.configure(
  { reducedMotion: reduced.matches, visible: !document.hidden },
  performance.now(),
);
reduced.addEventListener("change", () => {
  pet.configure({ reducedMotion: reduced.matches }, performance.now());
  render();
  schedule();
});
document
  .querySelectorAll("button[data-action]")
  .forEach((button) =>
    button.addEventListener("click", () =>
      window.pet.act(button.dataset.action).catch(failure),
    ),
  );
character.addEventListener("pointerdown", (event) => {
  if (event.button !== 0 || pointer) return;
  event.preventDefault();
  character.focus({ preventScroll: true });
  character.setPointerCapture(event.pointerId);
  pointer = {
    id: event.pointerId,
    x: event.clientX,
    y: event.clientY,
    moved: false,
    started: window.pet.act("drag-start"),
    moving: null,
  };
  pointer.started.catch(failure);
});
character.addEventListener("pointermove", (event) => {
  const session = pointer;
  if (!session || event.pointerId !== session.id) return;
  if (
    !session.moved &&
    Math.hypot(event.clientX - session.x, event.clientY - session.y) >= 6
  ) {
    session.moved = true;
    command("drag-start");
  }
  if (session.moved && !session.moving)
    session.moving = session.started
      .then(() => window.pet.act("drag-move"))
      .catch(failure)
      .finally(() => {
        session.moving = null;
      });
});
async function finishPointer(cancel = false) {
  const session = pointer;
  if (!session) return;
  pointer = null;
  if (character.hasPointerCapture(session.id))
    character.releasePointerCapture(session.id);
  try {
    await session.started;
    await session.moving;
    const nativeMoved = await window.pet.act("drag-end");
    command("drag-end");
    if (!cancel && !session.moved && !nativeMoved) command("tap");
  } catch {
    command("drag-end");
    failure();
  }
}
character.addEventListener("pointerup", () => void finishPointer());
character.addEventListener("pointercancel", () => void finishPointer(true));
character.addEventListener("lostpointercapture", () => {
  if (pointer) void finishPointer(true);
});
character.addEventListener("contextmenu", (event) => {
  event.preventDefault();
  void finishPointer(true);
  window.pet.act("menu").catch(failure);
});
character.addEventListener("keydown", (event) => {
  if (["Enter", " "].includes(event.key)) {
    event.preventDefault();
    command("tap");
  } else if (event.key === "Escape") {
    event.preventDefault();
    void finishPointer(true);
    command("cancel");
  } else if (
    event.key === "ContextMenu" ||
    (event.shiftKey && event.key === "F10")
  ) {
    event.preventDefault();
    window.pet.act("menu").catch(failure);
  }
});
document.addEventListener("visibilitychange", () => {
  if (document.hidden) void finishPointer(true);
  pet.configure({ visible: !document.hidden }, performance.now());
  render();
  schedule();
});
await Promise.all(
  Object.entries(sources).map(async ([key, src]) => {
    try {
      const preload = new Image();
      preload.src = src;
      await preload.decode();
      loaded.add(key);
    } catch {
      character.dataset.assetError = "true";
    }
  }),
);
character.dataset.ready = "true";
render();
schedule();
