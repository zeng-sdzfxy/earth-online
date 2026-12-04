import chapterDawn from "./assets/chapter-dawn.webp";
import fieldStation from "./assets/field-station.webp";
import firstSignal from "./assets/first-signal.webp";
import rainCity from "./assets/rain-city.webp";
import valleyEcho from "./assets/valley-echo.webp";
import { personalizedArtwork } from "./personalized-art.ts";

const dawn = { src: chapterDawn, alt: "雨后曙光照进城市瞭望台" };
const rain = { src: rainCity, alt: "雨夜里的城市天际线" };
const artwork = new Map([
  ["chapter-dawn", dawn],
  ["rain-city", rain],
  ["first-signal", { src: firstSignal, alt: "雨夜城市屋顶的信号中继塔" }],
  ["field-station", { src: fieldStation, alt: "荒野中的观测站" }],
  ["valley-echo", { src: valleyEcho, alt: "山谷回声章节插画" }],
]);

function resolveArtwork(key?: string) {
  return typeof key === "string" && key.length > 0
    ? (artwork.get(key) ?? personalizedArtwork(key))
    : undefined;
}

export function storyArtwork(key?: string) {
  return resolveArtwork(key)?.src ?? rain.src;
}

export function reportIllustration(report: { id?: string; artKey?: string }) {
  const stored = resolveArtwork(report.artKey);
  if (stored) return stored;

  const chapterId =
    typeof report.id === "string" && report.id.startsWith("chapter:")
      ? report.id.slice("chapter:".length)
      : undefined;
  return (chapterId ? artwork.get(chapterId) : undefined) ?? dawn;
}

export function reportArtwork(report: { id?: string; artKey?: string }) {
  return reportIllustration(report).src;
}
