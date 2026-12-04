export function customChapterTitles(actions: readonly string[]) {
  const usedTitles = new Set<string>();
  return actions.map((action, index) => {
    const task = action.trim();
    if (!task) return "";
    const match = /^(梳理|复盘|绘制|完成)\s*(.+)$/.exec(task);
    let heading = task;
    if (match) {
      const [, verb, object] = match;
      heading =
        verb === "完成"
          ? object
          : verb === "绘制" && object.length > 1 && object.endsWith("图")
            ? `${object.slice(0, -1)}成图`
            : `${object}${verb}`;
    }
    let title = heading;
    let suffix = index + 1;
    while (usedTitles.has(title)) title = `${heading} · 第 ${suffix++} 章`;
    usedTitles.add(title);
    return title;
  });
}

export function customArtKey(
  goal: string,
  task: string,
  completed: string[] = [],
) {
  return `custom:v1:${encodeURIComponent(JSON.stringify({ goal, task, completed }))}`;
}

export interface ChapterEvidence {
  id: string;
  title: string;
  completedAt: string;
  day: string;
  exp: number;
  coins: number;
}

export interface LifeChapterReport {
  id: string;
  title: string;
  artKey: string;
  at: string;
  nextTitle: string | null;
  exp: number;
  coins: number;
  entry: ChapterEvidence;
}

export interface LifeChapter {
  id: string;
  title: string;
  task: string;
  status: "current" | "locked" | "settled";
  report: LifeChapterReport | null;
  changed: boolean;
}

export interface LifeChaptersState {
  lines: { id: string; title: string; chapters: LifeChapter[] }[];
  eligible: ChapterEvidence[];
}
