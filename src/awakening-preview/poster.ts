import { reportArtwork } from "./chapter-art.ts";

type Poster = {
  id?: string;
  artKey?: string;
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

export async function downloadPoster(report: Poster, paidOnly = false) {
  const canvas = document.createElement("canvas");
  canvas.width = 860;
  canvas.height = 1120;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("无法创建海报");
  ctx.fillStyle = "#102633";
  ctx.fillRect(0, 0, 860, 1120);
  try {
    const art = new Image();
    art.src = reportArtwork(report);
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
  shade.addColorStop(0.49, "#071019ce");
  shade.addColorStop(1, "#071019");
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, 860, 1120);
  ctx.strokeStyle = "#a1d0d8";
  ctx.strokeRect(26, 26, 808, 1068);
  ctx.fillStyle = "#e7bf79";
  ctx.font = '600 30px "Microsoft YaHei", sans-serif';
  ctx.fillText("地球 Online  /  通关档案", 68, 660);
  ctx.fillStyle = "#fff5df";
  ctx.font = '700 62px "Microsoft YaHei", sans-serif';
  ctx.fillText(report.title, 68, 744, 724);
  ctx.fillStyle = "#e3dcd1";
  ctx.font = '400 26px "Microsoft YaHei", sans-serif';
  ctx.fillText(reportDate(report.at), 68, 794);
  if (report.equippedTitles.length > 0) {
    ctx.fillText(report.equippedTitles.join(" · "), 68, 835, 724);
  }
  ctx.strokeStyle = "#a1d0d866";
  ctx.beginPath();
  ctx.moveTo(68, 865);
  ctx.lineTo(792, 865);
  ctx.stroke();

  const stats = [
    { label: "完成行动", value: String(report.actions), x: 68, y: 903 },
    { label: "行动天数", value: String(report.days), x: 443, y: 903 },
    { label: "成长经验", value: `+${report.exp} EXP`, x: 68, y: 992 },
    { label: "系统币", value: `+${report.coins}`, x: 320, y: 992 },
    { label: "信号碎片", value: `+${report.fragments}`, x: 570, y: 992 },
  ];
  for (const { label, value, x, y } of paidOnly ? stats.slice(0, 4) : stats) {
    ctx.fillStyle = "#c3d7dd";
    ctx.font = '400 20px "Microsoft YaHei", sans-serif';
    ctx.fillText(label, x, y);
    ctx.fillStyle = "#91e9f2";
    ctx.font = '700 33px "Microsoft YaHei", sans-serif';
    ctx.fillText(value, x, y + 37, 217);
  }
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
