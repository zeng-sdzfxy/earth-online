import { receiveOnlineAudio, stopOnlineAudio } from "./online-audio.js";
import { PetInteraction } from "./interaction.js";
import { PetMesh } from "./mesh.js";
const character = document.querySelector(".character");
const image = document.querySelector(".character-image");
const reaction = document.querySelector("#reaction");
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
const pet = new PetInteraction(performance.now());
const sources = {
  idle: "assets/white-dragon-v1.png",
  blink: "assets/white-dragon-blink-v1.png",
  wave: "assets/white-dragon-wave-v1.png",
  talk: "assets/white-dragon-talk-v1.png",
};
const loaded = new Set(["idle"]);
const textures = new Map();
let mesh,
  activeSpeech,
  bubbleTimer,
  mouthTimer,
  lastResting,
  notice = "",
  noticeTimer;
let timer,
  pointer,
  motionEnabled = true;
const labels = {
  online: "主系统在线 · 互动可用",
  "model-unavailable": "主系统在线 · AI 暂不可用",
  offline: "主系统离线 · 仍可互动",
};
function failure() {
  notice = "操作失败，请通过托盘重试。";
  const hint = document.querySelector("#inline-hint");
  if (hint) {
    hint.textContent = notice;
    hint.hidden = false;
  }
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => {
    notice = "";
    if (hint) hint.hidden = true;
    render();
  }, 8000);
  render();
}
function render() {
  const view = pet.view();
  if (lastResting !== view.resting) {
    lastResting = view.resting;
    window.pet
      .act(view.resting ? "activity-rest" : "activity-awake")
      .catch(failure);
  }
  character.dataset.state = view.state;
  character.dataset.motion = String(view.animate);
  let frame = loaded.has(view.frame) ? view.frame : "idle";
  const speaking = !!activeSpeech?.speaking && view.animate && !view.resting;
  if (
    speaking &&
    frame === "idle" &&
    Math.floor(performance.now() / 150) % 2 === 0 &&
    loaded.has("talk")
  )
    frame = "talk";
  if (image.getAttribute("src") !== sources[frame]) image.src = sources[frame];
  const baseReply =
    character.dataset.assetError === "true"
      ? `${view.reply}（部分动作素材未加载）`
      : view.reply;
  const reply = activeSpeech?.text ?? (notice || baseReply);
  if (reaction.textContent !== reply) reaction.textContent = reply;
  reaction.hidden = !activeSpeech?.text && !notice;
  if (mesh && textures.has(frame)) {
    mesh.setFrame(frame, textures.get(frame));
    mesh.setView({
      ...view,
      state: speaking && view.state === "idle" ? "talk" : view.state,
    });
  }
  clearTimeout(mouthTimer);
  if (speaking) mouthTimer = setTimeout(render, 150);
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
  if (action === "tap") window.pet.act("speak-click").catch(failure);
  if (action === "cancel") window.pet.act("cancel-speech").catch(failure);
}
function applyState(state) {
  document.querySelector("#connection").textContent =
    labels[state.connection] || labels.offline;
  document.querySelector("#position").textContent = state.positionError
    ? "位置未保存，请检查目录权限"
    : state.preferencesError
      ? "桌宠偏好未保存，请检查目录权限"
      : !state.motionEnabled
        ? "动画已暂停 · 点击仍可回应"
        : reduced.matches
          ? "遵循系统减少动画设置"
          : "左键互动 · 拖动移动 · 右键菜单";
  const warning = state.positionError || state.preferencesError;
  if (warning) notice = document.querySelector("#position").textContent;
  else if (notice.includes("未保存")) notice = "";
  if (motionEnabled !== state.motionEnabled) {
    motionEnabled = state.motionEnabled;
    pet.configure({ motionEnabled }, performance.now());
    render();
    schedule();
  }
  render();
}
function speechEvent(value) {
  if (
    [
      "audio",
      "audio-stop",
      "audio-pcm",
      "audio-done",
      "audio-phrase-end",
    ].includes(value.type)
  ) {
    receiveOnlineAudio(value, (payload) =>
      window.pet.audioAck(payload).catch(failure),
    );
    return;
  }
  if (value.type === "text") {
    clearTimeout(bubbleTimer);
    activeSpeech = { id: value.id, text: value.text, speaking: false };
    bubbleTimer = setTimeout(() => {
      if (activeSpeech?.id === value.id) {
        activeSpeech = null;
        render();
      }
    }, 8000);
  } else if (activeSpeech?.id === value.id) {
    if (value.type === "phrase") activeSpeech.text = value.text;
    if (value.type === "start") {
      clearTimeout(bubbleTimer);
      activeSpeech.speaking = true;
    } else if (value.type === "clear") {
      clearTimeout(bubbleTimer);
      activeSpeech = null;
    } else if (value.type === "end") {
      activeSpeech.speaking = false;
      if (value.error) activeSpeech.text += "（语音暂不可用）";
      bubbleTimer = setTimeout(() => {
        if (activeSpeech?.id === value.id) {
          activeSpeech = null;
          render();
        }
      }, 8000);
    }
  }
  render();
}
window.pet.onStatus(applyState);
window.pet.onCommand(command);
window.pet.onSpeech(speechEvent);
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
  window.pet
    .act(document.hidden ? "activity-hidden" : "activity-visible")
    .catch(failure);
});
document.addEventListener(
  "keydown",
  (event) => {
    if (["Tab", "Enter", " ", "F10"].includes(event.key)) {
      document.body.classList.add("keyboard-mode");
      if (document.activeElement === character)
        document.body.classList.add("character-keyboard-focus");
    }
  },
  true,
);
document.addEventListener(
  "pointerdown",
  () => {
    document.body.classList.remove("keyboard-mode", "character-keyboard-focus");
  },
  true,
);
character.addEventListener("focus", () =>
  document.body.classList.toggle(
    "character-keyboard-focus",
    document.body.classList.contains("keyboard-mode"),
  ),
);
character.addEventListener("blur", () =>
  document.body.classList.remove("character-keyboard-focus"),
);
await Promise.all(
  Object.entries(sources).map(async ([key, src]) => {
    try {
      const preload = new Image();
      preload.src = src;
      await preload.decode();
      loaded.add(key);
      textures.set(key, preload);
    } catch {
      character.dataset.assetError = "true";
    }
  }),
);
try {
  mesh = new PetMesh(character);
} catch {
  character.dataset.renderer = "image";
}
character.dataset.ready = "true";
render();
schedule();

let lastWheelAt = 0;
character.addEventListener(
  "wheel",
  (event) => {
    event.preventDefault();
    const now = performance.now();
    if (now - lastWheelAt < 180 || event.deltaY === 0) return;
    lastWheelAt = now;
    window.pet.act(event.deltaY < 0 ? "size-up" : "size-down").catch(failure);
  },
  { passive: false },
);
