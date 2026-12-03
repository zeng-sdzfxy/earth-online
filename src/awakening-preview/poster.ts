import reportArt from "./assets/chapter-dawn.webp";

type Poster = {
  title: string;
  at: string;
  actions: number;
  days: number;
  exp: number;
  coins: number;
  fragments: number;
  equippedTitles: string[];
};

export function reportDate(date: string) {
  return new Intl.DateTimeFormat("zh-CN", {
    dateStyle: "medium",
    timeZone: "Asia/Shanghai",
  }).format(new Date(date));
}

export async function downloadPoster(report: Poster) {
  const canvas = document.createElement("canvas");
  canvas.width = 860;
  canvas.height = 1120;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("无法创建海报");
  ctx.fillStyle = "#102633";
  ctx.fillRect(0, 0, 860, 1120);
  try {
    const art = new Image();
    art.src = reportArt;
    await art.decode();
    const scale = Math.max(860 / art.width, 1120 / art.height);
    ctx.drawImage(
      art,
      (860 - art.width * scale) / 2,
      (1120 - art.height * scale) / 2,
      art.width * scale,
      art.height * scale,
    );
  } catch {
    const sky = ctx.createRadialGradient(450, 340, 15, 450, 340, 620);
    sky.addColorStop(0, "#a47a49");
    sky.addColorStop(1, "#0b2633");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, 860, 1120);
  }
  const shade = ctx.createLinearGradient(0, 390, 0, 1040);
  shade.addColorStop(0, "#07101900");
  shade.addColorStop(1, "#071019");
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, 860, 1120);
  ctx.strokeStyle = "#a1d0d8";
  ctx.strokeRect(26, 26, 808, 1068);
  ctx.fillStyle = "#e7bf79";
  ctx.font = '600 30px "Microsoft YaHei", sans-serif';
  ctx.fillText("地球 Online  /  通关档案", 68, 665);
  ctx.fillStyle = "#fff5df";
  ctx.font = '700 62px "Microsoft YaHei", sans-serif';
  ctx.fillText(report.title, 68, 765, 724);
  ctx.font = '400 28px "Microsoft YaHei", sans-serif';
  ctx.fillText(
    [reportDate(report.at), ...report.equippedTitles].join(" · "),
    68,
    842,
    724,
  );
  ctx.fillStyle = "#91e9f2";
  ctx.fillText(
    [
      report.actions + " 项行动",
      report.days + " 天",
      "+" + report.exp + " EXP",
      "+" + report.coins + " 系统币",
      "+" + report.fragments + " 信号碎片",
    ].join("    "),
    68,
    975,
    724,
  );
  const png = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, "image/png"),
  );
  if (!png) throw new Error("无法生成 PNG 海报");
  const url = URL.createObjectURL(png);
  const link = document.createElement("a");
  link.href = url;
  link.download = "地球Online-通关海报.png";
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
}
