const labels = {
  online: "主系统在线 · 仅连接状态",
  "model-unavailable": "主系统在线 · AI 暂不可用",
  offline: "主系统离线 · 恢复后自动连接",
};
async function refresh() {
  try {
    const state = await window.pet.status();
    document.querySelector("#connection").textContent =
      labels[state.connection] || labels.offline;
    document.querySelector("#position").textContent = state.positionError
      ? "位置未保存 · 请检查桌宠目录权限"
      : "拖动星球移动 · 托盘可找回";
  } catch {
    document.querySelector("#connection").textContent = labels.offline;
  }
}
document.querySelectorAll("button[data-action]").forEach((button) => {
  button.addEventListener("click", () =>
    window.pet.act(button.dataset.action).catch(() => {
      document.querySelector("#connection").textContent =
        "操作失败 · 请通过托盘重试";
    }),
  );
});
refresh();
setInterval(refresh, 3000);
