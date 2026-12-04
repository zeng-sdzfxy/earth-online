import {
  Badge,
  ChevronDown,
  Coins,
  Disc3,
  Radio,
  ScanLine,
  Store,
  Sunrise,
  type LucideIcon,
} from "lucide-react";
import { useState } from "react";
import vault from "./assets/exchange-vault.webp";
import "./preview-exchange.css";

const categories = ["全部", "收藏品", "外观", "体验券"] as const;
type Category = (typeof categories)[number];

const catalog: readonly {
  name: string;
  category: Exclude<Category, "全部">;
  cost: number;
  accent: "amber" | "blue" | "violet" | "jade";
  description: string;
  icon: LucideIcon;
}[] = [
  {
    name: "夜巡徽章",
    category: "收藏品",
    cost: 24,
    accent: "amber",
    icon: Badge,
    description:
      "留给巡夜归来的第一枚徽章。铜色外圈刻有城市高塔，中心保留一块暖色光面。",
  },
  {
    name: "回声信标",
    category: "收藏品",
    cost: 48,
    accent: "blue",
    icon: Radio,
    description:
      "收藏柜里的通讯仪器样品。蓝色波纹沿表盘散开，像夜里收到的第一道短讯。",
  },
  {
    name: "星轨海报框",
    category: "外观",
    cost: 64,
    accent: "violet",
    icon: ScanLine,
    description:
      "通关海报的展示样式。两侧星轨绕过战绩区，给章节标题留出完整画面。",
  },
  {
    name: "曙光观测券",
    category: "体验券",
    cost: 36,
    accent: "jade",
    icon: Sunrise,
    description: "为自己留一段看日出的时间。券面以城中最高观测台为图案。",
  },
];

export default function PreviewExchange({ coins }: { coins: number }) {
  const [category, setCategory] = useState<Category>("全部");
  const visible = catalog.filter(
    (item) => category === "全部" || item.category === category,
  );

  return (
    <section className="page-body preview-exchange">
      <header className="exchange-banner">
        <img src={vault} alt="" className="exchange-banner-art" />
        <div className="exchange-banner-copy">
          <div className="eyebrow">
            <Store size={15} aria-hidden="true" /> 样品展示
          </div>
          <h1>奖励商店</h1>
          <p>查看收藏纪念品、海报外观和体验券。</p>
        </div>
        <div className="exchange-balance">
          <span>演示余额</span>
          <strong>
            <Coins size={19} aria-hidden="true" /> {coins}
          </strong>
          <small>系统币</small>
        </div>
      </header>

      <div className="exchange-categories" role="group" aria-label="奖励分类">
        {categories.map((label) => (
          <button
            type="button"
            key={label}
            onClick={() => setCategory(label)}
            aria-pressed={label === category}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="exchange-catalog">
        {visible.map(
          ({ name, category: kind, cost, accent, description, icon: Icon }) => (
            <article className="exchange-item" data-accent={accent} key={name}>
              <div className="exchange-item-illustration" aria-hidden="true">
                <Disc3 className="exchange-item-dial" strokeWidth={0.45} />
                <span className="exchange-item-object">
                  <Icon size={39} strokeWidth={1.45} />
                </span>
              </div>
              <div className="exchange-item-copy">
                <p className="exchange-kind">{kind}</p>
                <h2>{name}</h2>
                <div className="exchange-cost">
                  <Coins size={14} aria-hidden="true" /> {cost} 系统币
                </div>
                <details>
                  <summary>
                    查看样品 <ChevronDown size={14} aria-hidden="true" />
                  </summary>
                  <p>{description}</p>
                </details>
              </div>
            </article>
          ),
        )}
      </div>
    </section>
  );
}
