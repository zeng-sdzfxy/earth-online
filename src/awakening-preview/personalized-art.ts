const prefix = "custom:v1:";
const width = 900;
const height = 1200;

interface ArtworkInput {
  goal: string;
  task: string;
  completed: string[];
}

type Random = () => number;

function readInput(key: string): ArtworkInput | undefined {
  if (!key.startsWith(prefix) || key.length > 32_000) return;
  try {
    const value: Partial<ArtworkInput> | null = JSON.parse(
      decodeURIComponent(key.slice(prefix.length)),
    );
    if (
      !value ||
      typeof value.goal !== "string" ||
      !value.goal.trim() ||
      typeof value.task !== "string" ||
      !value.task.trim() ||
      !Array.isArray(value.completed) ||
      value.completed.length > 32 ||
      !value.completed.every((task) => typeof task === "string")
    )
      return;
    return value as ArtworkInput;
  } catch {
    return;
  }
}

function seeded(text: string): Random {
  let state = 2166136261;
  for (let i = 0; i < text.length; i++) {
    state = Math.imul(state ^ text.charCodeAt(i), 16777619);
  }
  return () => {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function point(value: number) {
  return Math.round(value * 10) / 10;
}

function hsl(hue: number, saturation: number, lightness: number) {
  return `hsl(${hue % 360},${saturation}%,${lightness}%)`;
}

function engraving(rows: number, random: Random) {
  return Array.from({ length: rows }, (_, i) => {
    const y = -26 + i * 13;
    const size = 31 + point(random() * 27);
    return `<path d="M-94 ${y + 13}q30-9 ${size}-5m67 5q27-4 ${size} 5"/>`;
  }).join("");
}

function openBook(random: Random) {
  const spread = 134 + point(random() * 31);
  return `<path d="M0-54Q-70-100-${spread}-62L-${spread + 20} 57Q-58 41 0 96Q58 41 ${spread + 20} 57L${spread}-62Q70-100 0-54Z" fill="url(#plate)" stroke-width="3"/>
    <path d="M0-54V96M-${spread + 14} 69Q-60 56 0 109Q60 56 ${spread + 14} 69" stroke-width="2"/>
    <g opacity=".65">${engraving(5, random)}</g>`;
}

function circuit(random: Random) {
  const branches = Array.from({ length: 13 }, (_, i) => {
    const angle = (i / 13) * 360;
    const bend = point((random() - 0.5) * 34);
    const trace = point(84 + random() * 69);
    return `<g transform="rotate(${point(angle)})"><path d="M48 0H${trace - 36}l16 ${bend}H${trace}"/><circle cx="${trace}" cy="${bend}" r="4" fill="currentColor"/></g>`;
  }).join("");
  return `${branches}<path d="M0-68 65-4 0 68-65-4Z" fill="url(#plate)" stroke-width="3"/>
    <path d="M0-40 37-4 0 37-37-4Z" fill="none" stroke-width="2"/><circle cy="-4" r="8" fill="currentColor"/>`;
}

function track(random: Random) {
  const rotation = point(-16 - random() * 12);
  const rings = Array.from(
    { length: 5 },
    (_, i) =>
      `<ellipse rx="${82 + i * 15}" ry="${41 + i * 8}" opacity="${0.48 + i * 0.08}"/>`,
  ).join("");
  return `<g transform="rotate(${rotation})">${rings}<path d="M87 0H149M-130 20h22m-26 10h18" stroke-width="2"/>
    <path d="M-35 31-8 3h-8l34-38-14 38h13Z" fill="currentColor" stroke-width="1"/></g>`;
}

function survey(random: Random) {
  const summit = -130 + point(random() * 29);
  return `<path d="M-169 91-103-24-74 11-3 ${summit} 105 20 136-17 173 91Z" fill="url(#plate)" stroke-width="2.4"/>
    <path d="M-46-39-3 ${summit} 45-41 13-50 0-35-19-52ZM-169 103Q-66 79 31 109T169 99" stroke-width="1.5"/>
    <circle cx="-3" cy="${summit}" r="5" fill="currentColor"/>`;
}

function strokes(random: Random) {
  return Array.from({ length: 10 }, (_, i) => {
    const y = -97 + i * 20;
    const curl = 30 + point(random() * 72);
    const end = 86 + point(random() * 51);
    return `<path d="M-${end} ${y + 69}Q-22 ${y - curl} ${end} ${y - 15}" stroke-width="${10 - i * 0.7}" opacity="${point(0.4 + random() * 0.52)}"/>`;
  }).join("");
}

function relay(random: Random) {
  const separation = 87 + point(random() * 31);
  return `<path d="M-${separation} 85-83-49-60 85M${separation} 85 83-49 60 85M-119 85h58m122 0h58" fill="url(#plate)" stroke-width="2.4"/>
    <path d="M-83-49Q0-143 83-49M-83-49Q0-100 83-49M-83-49H83" opacity=".74"/>
    <circle cx="-83" cy="-49" r="7" fill="currentColor"/><circle cx="83" cy="-49" r="7" fill="currentColor"/><circle cx="0" cy="-95" r="5" fill="currentColor"/>`;
}

const motifs = [
  {
    matches:
      /编程|编码|代码|开发|算法|软件|调试|网页|构建|编译|工程|code|programm|develop|build/i,
    render: circuit,
    hue: 183,
    alt: "像电路一样铺开的任务路径",
  },
  {
    matches:
      /跑步|健身|运动|锻炼|骑行|瑜伽|拉伸|跑完|跑道|体能|running|fitness|exercise/i,
    render: track,
    hue: 22,
    alt: "从跑道升起的跃动轨迹",
  },
  {
    matches:
      /绘画|画画|画一|色彩|插画|设计|创作|写作|音乐|草稿|art|sketch|draw|writ/i,
    render: strokes,
    hue: 278,
    alt: "在光场中展开的创作笔触",
  },
  {
    matches:
      /读完|读书|学习|背诵|复习|阅读|作业|上课|资料|考试|study|read|learn/i,
    render: openBook,
    hue: 47,
    alt: "展开并亮起笔记的书页",
  },
  {
    matches:
      /旅行|山谷|爬山|登山|徒步|森林|植物|观测|调查|自然|hike|mountain|forest|travel/i,
    render: survey,
    hue: 153,
    alt: "沿山峰延伸的调查路线",
  },
  {
    matches: /协作|会议|沟通|分享|联络|联系|讲座|团队|交流|meeting|team|share/i,
    render: relay,
    hue: 207,
    alt: "两座中继塔之间连接的信号",
  },
] as const;

const defaultMotif = { render: relay, hue: 194, alt: "延伸到远方的信号路径" };

function identify(input: ArtworkInput) {
  for (const text of [input.task, input.goal, input.completed.join(" ")]) {
    const match = motifs.find(({ matches }) => matches.test(text));
    if (match) return match;
  }
  return defaultMotif;
}

function terrain(random: Random, base: number, range: number) {
  const outline = Array.from({ length: 15 }, (_, i) => {
    const x = i * 67;
    const shoulder = Math.sin(i * 0.74) * range * 0.25;
    return `L${x} ${point(base + shoulder - random() * range)}`;
  }).join("");
  return `M0 ${height}${outline}V${height}Z`;
}

function stars(random: Random, color: string) {
  const dots = Array.from({ length: 34 }, () => {
    const x = point(random() * width);
    const y = point(18 + random() * 780);
    const size = point(0.6 + random() * 2.6);
    return `<circle cx="${x}" cy="${y}" r="${size}" opacity="${point(0.15 + random() * 0.57)}"/>`;
  }).join("");
  return `<g fill="${color}">${dots}</g>`;
}

function completionLights(input: ArtworkInput, x: number, y: number) {
  return input.completed
    .map((task, index) => {
      const random = seeded(`${input.goal}/${task}/${index}`);
      const angle =
        (index / Math.max(input.completed.length, 3)) * (Math.PI * 1.48) + 0.8;
      const radius = 175 + random() * 43;
      const nodeX = point(x + Math.cos(angle) * radius);
      const nodeY = point(y + Math.sin(angle) * radius * 0.68);
      return `<circle cx="${nodeX}" cy="${nodeY}" r="10" fill="none" opacity=".8"/><circle cx="${nodeX}" cy="${nodeY}" r="3.7" fill="currentColor"/>`;
    })
    .join("");
}

function render(input: ArtworkInput) {
  const goalRandom = seeded(input.goal);
  const taskRandom = seeded(`${input.goal}\n${input.task}`);
  const recordRandom = seeded(JSON.stringify(input.completed));
  const motif = identify(input);
  const hue = motif.hue + Math.floor(taskRandom() * 22) - 11;
  const accent = hsl(hue, 85, 76);
  const gold = hsl(hue + 111 + Math.floor(recordRandom() * 15), 84, 72);
  const x = point(455 + (taskRandom() - 0.5) * 183);
  const y = point(508 + (taskRandom() - 0.5) * 156);
  const scale = point(1.25 + taskRandom() * 0.46);
  const halo = point(246 + goalRandom() * 63);
  const ground = 830 + Math.floor(goalRandom() * 89);
  const far = terrain(goalRandom, ground, 164);
  const middle = terrain(goalRandom, ground + 88, 186);
  const foreground = terrain(taskRandom, ground + 242, 140);
  const geometry = motif.render(taskRandom);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
    <defs>
      <linearGradient id="sky" x2="0" y2="1">
        <stop stop-color="#060e1c"/><stop offset=".45" stop-color="${hsl(hue + 38, 39, 22)}"/><stop offset="1" stop-color="#051217"/>
      </linearGradient>
      <radialGradient id="aura" gradientUnits="userSpaceOnUse" cx="${x}" cy="${y}" r="${halo}">
        <stop stop-color="${accent}" stop-opacity=".47"/><stop offset=".52" stop-color="${hsl(hue, 72, 53)}" stop-opacity=".22"/><stop offset="1" stop-color="${accent}" stop-opacity="0"/>
      </radialGradient>
      <linearGradient id="plate" x2=".67" y2="1">
        <stop stop-color="${hsl(hue, 67, 47)}" stop-opacity=".77"/><stop offset="1" stop-color="${hsl(hue + 55, 46, 16)}" stop-opacity=".98"/>
      </linearGradient>
      <linearGradient id="horizon" x2="0" y2="1"><stop stop-color="${gold}" stop-opacity="0"/><stop offset=".47" stop-color="${gold}" stop-opacity=".27"/><stop offset="1" stop-color="${gold}" stop-opacity="0"/></linearGradient>
      <pattern id="grid" width="28" height="28" patternUnits="userSpaceOnUse"><path d="M28 0H0V28" fill="none" stroke="${accent}" opacity=".11"/></pattern>
    </defs>
    <path d="M0 0H900V1200H0Z" fill="url(#sky)"/>
    <path d="M0 ${ground - 147}H900V${ground + 176}H0Z" fill="url(#horizon)"/>
    ${stars(taskRandom, accent)}
    <path d="${far}" fill="${hsl(hue + 13, 30, 20)}" stroke="${gold}" stroke-opacity=".37"/>
    <path d="${middle}" fill="${hsl(hue + 13, 40, 11)}" stroke="${accent}" stroke-opacity=".27"/>
    <path d="${foreground}" fill="#06121e" stroke="${accent}" stroke-opacity=".18"/>
    <rect width="900" height="1200" fill="url(#grid)" opacity=".52"/>
    <circle cx="${x}" cy="${y}" r="${halo}" fill="url(#aura)"/>
    <g fill="none" stroke="${accent}" opacity=".48">
      <circle cx="${x}" cy="${y}" r="${halo - 16}" stroke-dasharray="2 12"/>
      <ellipse cx="${x}" cy="${y}" rx="${halo - 30}" ry="${halo - 108}" transform="rotate(-20 ${x} ${y})"/>
      <ellipse cx="${x}" cy="${y}" rx="${halo - 49}" ry="${halo - 130}" transform="rotate(24 ${x} ${y})"/>
    </g>
    <g stroke="${accent}" color="${accent}" stroke-linecap="round" stroke-linejoin="round" fill="none" transform="translate(${x} ${y}) scale(${scale})">${geometry}</g>
    <g stroke="${gold}" color="${gold}" fill="none">${completionLights(input, x, y)}</g>
    <path d="M34 103V38h81m670 0h81v65m0 988v70h-81m-670 0H34v-70" stroke="${accent}" stroke-opacity=".4" fill="none"/>
  </svg>`;
  const encoded = encodeURIComponent(svg).replace(
    /[!'()*]/g,
    (character) => `%${character.charCodeAt(0).toString(16)}`,
  );
  return {
    src: `data:image/svg+xml,${encoded}`,
    alt: `依据本章内容生成的插画，${motif.alt}`,
  };
}

const cache = new Map<string, ReturnType<typeof render>>();

export function personalizedArtwork(key: string) {
  const cached = cache.get(key);
  if (cached) return cached;
  const input = readInput(key);
  if (!input) return;
  const art = render(input);
  if (cache.size >= 24) {
    const oldest = cache.keys().next().value;
    if (oldest !== undefined) cache.delete(oldest);
  }
  cache.set(key, art);
  return art;
}
