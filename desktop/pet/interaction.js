const transient = new Set([
  "blink",
  "greet",
  "happy",
  "nod",
  "tilt",
  "stretch",
]);
export class PetInteraction {
  constructor(now = 0) {
    this.state = "idle";
    this.motionEnabled = true;
    this.reducedMotion = false;
    this.visible = true;
    this.until = 0;
    this.nextBlink = now + 5000;
    this.resume = "idle";
    this.tapIndex = 0;
  }
  configure(settings, now) {
    Object.assign(
      this,
      Object.fromEntries(
        Object.entries(settings).filter(([key]) =>
          ["motionEnabled", "reducedMotion", "visible"].includes(key),
        ),
      ),
    );
    if (
      (!this.visible && transient.has(this.state)) ||
      (!this.view().animate && this.state === "blink")
    )
      this.state = "idle";
    this.nextBlink = now + 5000;
  }
  command(action, now) {
    switch (action) {
      case "tap":
        this.state =
          this.state === "rest"
            ? "greet"
            : ["happy", "nod", "tilt", "stretch"][this.tapIndex++ % 4];
        this.until = now + 1800;
        break;
      case "greet":
        this.state = "greet";
        this.until = now + 1800;
        break;
      case "nod":
      case "tilt":
      case "stretch":
      case "happy":
        this.state = action;
        this.until = now + 2000;
        break;
      case "rest":
        this.state = "rest";
        break;
      case "wake":
      case "cancel":
        this.state = "idle";
        break;
      case "drag-start":
        this.resume = this.state === "rest" ? "rest" : "idle";
        this.state = "dragging";
        break;
      case "drag-end":
        if (this.state === "dragging") this.state = this.resume;
        break;
      default:
        throw new Error("Unsupported pet interaction");
    }
    this.nextBlink = now + 5000;
  }
  tick(now) {
    if (!this.visible) return;
    if (transient.has(this.state) && now >= this.until) {
      this.state = "idle";
      this.nextBlink = now + 5000;
    } else if (
      this.state === "idle" &&
      this.view().animate &&
      now >= this.nextBlink
    ) {
      this.state = "blink";
      this.until = now + 180;
    }
  }
  nextDelay(now) {
    if (!this.visible) return null;
    if (transient.has(this.state)) return Math.max(0, this.until - now);
    return this.state === "idle" && this.view().animate
      ? Math.max(0, this.nextBlink - now)
      : null;
  }
  view() {
    return {
      state: this.state,
      resting:
        this.state === "rest" ||
        (this.state === "dragging" && this.resume === "rest"),
      animate:
        this.motionEnabled &&
        !this.reducedMotion &&
        this.visible &&
        this.state !== "dragging",
      frame: ["blink", "rest"].includes(this.state)
        ? "blink"
        : ["greet", "happy"].includes(this.state)
          ? "wave"
          : "idle",
      reply: {
        idle: "左键打招呼，右键还有更多操作。",
        blink: "左键打招呼，右键还有更多操作。",
        greet: "你好呀！按自己的节奏来就好。",
        happy: "在呢！很高兴见到你。",
        rest: "闭目休息中，点我就能唤醒。",
        dragging: "移动到你喜欢的位置吧。",
        nod: "主人，我在听呢。",
        tilt: "主人，是在叫我吗？",
        stretch: "主人，活动一下再继续吧。",
      }[this.state],
    };
  }
}
