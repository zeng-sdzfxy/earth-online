import type { CSSProperties } from "react";
import {
  AudioLines,
  BookOpen,
  MoonStar,
  Package,
  Radar,
  type LucideIcon,
} from "lucide-react";
import { PREVIEW_TITLES } from "./progress.ts";

const appearances: Record<
  string,
  { icon: LucideIcon; accent: string; outline: string }
> = {
  "night-voyager": {
    icon: MoonStar,
    accent: "#8bdaf7",
    outline:
      "polygon(50% 0, 89% 18%, 94% 60%, 76% 84%, 50% 100%, 24% 84%, 6% 60%, 11% 18%)",
  },
  quartermaster: {
    icon: Package,
    accent: "#e8b66c",
    outline:
      "polygon(22% 4%, 78% 4%, 96% 23%, 96% 77%, 78% 96%, 22% 96%, 4% 77%, 4% 23%)",
  },
  "signal-hunter": {
    icon: Radar,
    accent: "#79e4ac",
    outline: "polygon(50% 1%, 99% 31%, 88% 79%, 50% 99%, 12% 79%, 1% 31%)",
  },
  "chapter-walker": {
    icon: BookOpen,
    accent: "#bfb1ff",
    outline:
      "polygon(7% 5%, 93% 5%, 93% 92%, 69% 82%, 50% 95%, 31% 82%, 7% 92%)",
  },
  resonant: {
    icon: AudioLines,
    accent: "#ff91af",
    outline:
      "polygon(50% 0, 69% 17%, 92% 13%, 87% 37%, 100% 50%, 87% 63%, 92% 87%, 69% 83%, 50% 100%, 31% 83%, 8% 87%, 13% 63%, 0 50%, 13% 37%, 8% 13%, 31% 17%)",
  },
};

export function TitleBadge({ id, size = 40 }: { id: string; size?: number }) {
  const title = PREVIEW_TITLES.find((item) => item.id === id);
  const appearance = appearances[id];
  if (!title || !appearance) return null;
  const Icon = appearance.icon;

  return (
    <span
      className="title-badge"
      data-title={id}
      role="img"
      aria-label={title.name + "徽章"}
      title={title.name}
      style={
        {
          "--title-badge-size": size + "px",
          "--title-color": appearance.accent,
          "--title-outline": appearance.outline,
        } as CSSProperties
      }
    >
      <Icon
        size={Math.round(size * 0.46)}
        strokeWidth={1.65}
        aria-hidden="true"
      />
    </span>
  );
}
