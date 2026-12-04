import { useState } from "react";
import {
  Activity,
  AudioLines,
  ChevronDown,
  Database,
  Eye,
  Fingerprint,
  Monitor,
  ReceiptText,
  ShieldCheck,
  SlidersHorizontal,
  TrainFront,
  Utensils,
  Wallet,
  Wrench,
} from "lucide-react";
import "./preview-utilities.css";

const categories = {
  food: { name: "餐饮", color: "#8de5ca", icon: Utensils },
  travel: { name: "出行", color: "#8cc8ff", icon: TrainFront },
  work: { name: "工具", color: "#eec28d", icon: Wrench },
} as const;

const entries = [
  {
    id: 1,
    name: "工作日晚餐",
    category: "food",
    day: "12 月 3 日",
    cents: 4800,
  },
  {
    id: 2,
    name: "地铁充值",
    category: "travel",
    day: "12 月 3 日",
    cents: 2650,
  },
  {
    id: 3,
    name: "文件同步服务",
    category: "work",
    day: "12 月 2 日",
    cents: 6800,
  },
  {
    id: 4,
    name: "通勤车费",
    category: "travel",
    day: "12 月 1 日",
    cents: 1800,
  },
  { id: 5, name: "午餐", category: "food", day: "12 月 1 日", cents: 3990 },
] as const;

type Category = keyof typeof categories;
const categoryIds = Object.keys(categories) as Category[];
const categoryTotals = categoryIds.map((key) => ({
  key,
  ...categories[key],
  cents: entries.reduce(
    (sum, entry) => (entry.category === key ? sum + entry.cents : sum),
    0,
  ),
}));
const monthlySpend = entries.reduce((sum, entry) => sum + entry.cents, 0);
const budget = 120_000;
const moneyFormat = new Intl.NumberFormat("zh-CN", {
  style: "currency",
  currency: "CNY",
});
const money = (cents: number) => moneyFormat.format(cents / 100);

export function PreviewExpenses() {
  const [category, setCategory] = useState<Category | "all">("all");
  const visible = entries.filter(
    (entry) => category === "all" || entry.category === category,
  );

  return (
    <section
      className="preview-utility utility-expenses"
      aria-labelledby="preview-expenses-title"
    >
      <header className="utility-heading">
        <p className="utility-kicker">
          <Wallet size={15} /> 个人账本
        </p>
        <h1 id="preview-expenses-title">记账</h1>
        <p className="utility-subtitle">12 月支出与明细 · 演示数据</p>
      </header>
      <div className="utility-expense-grid">
        <section
          className="utility-budget utility-panel"
          aria-labelledby="preview-budget-title"
        >
          <h2 id="preview-budget-title">本月预算剩余</h2>
          <strong className="utility-total">
            {money(budget - monthlySpend)}
          </strong>
          <div className="utility-budget-meter">
            <div>
              <span>已用 {money(monthlySpend)}</span>
              <span>预算 {money(budget)}</span>
            </div>
            <progress
              max={budget}
              value={monthlySpend}
              aria-label="本月预算使用进度"
            />
          </div>
        </section>
        <section
          className="utility-panel utility-categories"
          aria-labelledby="preview-categories-title"
        >
          <h2 id="preview-categories-title">支出去向</h2>
          <div className="utility-category-bar" aria-hidden="true">
            {categoryTotals.map(({ key, cents, color }) => (
              <i
                key={key}
                style={{ flexGrow: cents, backgroundColor: color }}
              />
            ))}
          </div>
          <div
            className="utility-category-filters"
            role="group"
            aria-label="选择支出分类"
          >
            {categoryTotals.map(({ key, cents, color, name }) => (
              <button
                key={key}
                type="button"
                aria-pressed={category === key}
                onClick={() => setCategory(category === key ? "all" : key)}
              >
                <i style={{ backgroundColor: color }} aria-hidden="true" />
                <span>{name}</span>
                <strong>{money(cents)}</strong>
              </button>
            ))}
          </div>
        </section>
      </div>
      <section
        className="utility-ledger utility-panel"
        aria-labelledby="preview-ledger-title"
      >
        <header>
          <div>
            <ReceiptText size={18} aria-hidden="true" />
            <h2 id="preview-ledger-title">支出明细</h2>
          </div>
          <div>
            <span aria-live="polite">
              {category === "all" ? "全部" : categories[category].name} ·{" "}
              {visible.length} 笔
            </span>
            {category !== "all" && (
              <button type="button" onClick={() => setCategory("all")}>
                查看全部
              </button>
            )}
          </div>
        </header>
        <ul>
          {visible.map((entry) => {
            const group = categories[entry.category];
            const Icon = group.icon;
            return (
              <li key={entry.id}>
                <span
                  className="utility-expense-icon"
                  style={{ color: group.color }}
                >
                  <Icon size={17} aria-hidden="true" />
                </span>
                <div>
                  <strong>{entry.name}</strong>
                  <small>
                    {entry.day} · {group.name}
                  </small>
                </div>
                <span className="utility-expense-value">
                  −{money(entry.cents)}
                </span>
              </li>
            );
          })}
        </ul>
      </section>
    </section>
  );
}

const preferences = [
  {
    id: "motion",
    label: "觉醒动效",
    icon: Activity,
    options: [
      { id: "full", label: "完整演出" },
      { id: "still", label: "静态亮相" },
    ],
  },
  {
    id: "audio",
    label: "演出音效",
    icon: AudioLines,
    options: [
      { id: "muted", label: "静音" },
      { id: "sound", label: "开声" },
    ],
  },
  {
    id: "display",
    label: "显示效果",
    icon: Eye,
    options: [
      { id: "city", label: "城市氛围" },
      { id: "clear", label: "清晰面板" },
    ],
  },
] as const;

export function PreviewSettings() {
  const [motion, setMotion] = useState("full");
  const [audio, setAudio] = useState("muted");
  const [display, setDisplay] = useState("city");
  const setters = { motion: setMotion, audio: setAudio, display: setDisplay };
  const values = { motion, audio, display };

  return (
    <section
      className="preview-utility utility-settings"
      aria-labelledby="preview-settings-title"
    >
      <header className="utility-heading">
        <p className="utility-kicker">
          <SlidersHorizontal size={15} /> 控制面板
        </p>
        <h1 id="preview-settings-title">系统设置</h1>
        <p className="utility-subtitle">体验、档案与本机数据 · 演示布局</p>
      </header>
      <div className="utility-settings-grid">
        <section
          className="utility-panel utility-preferences"
          aria-labelledby="preview-experience-title"
        >
          <h2 id="preview-experience-title">体验</h2>
          {preferences.map(({ id, label, icon: Icon, options }) => (
            <fieldset className="utility-preference" key={id}>
              <legend>
                <Icon size={16} aria-hidden="true" /> {label}
              </legend>
              <div>
                {options.map((option) => (
                  <label key={option.id}>
                    <input
                      type="radio"
                      name={`preview-setting-${id}`}
                      checked={values[id] === option.id}
                      onChange={() => setters[id](option.id)}
                    />
                    <span>{option.label}</span>
                  </label>
                ))}
              </div>
            </fieldset>
          ))}
          <p className="utility-setting-note">当前选项只影响本页演示。</p>
        </section>
        <figure
          className="utility-setting-scene"
          data-motion={motion}
          data-display={display}
        >
          <div className="utility-setting-beacon" aria-hidden="true">
            <Monitor size={38} strokeWidth={1.3} />
          </div>
          <figcaption>
            <strong>系统联接</strong>
            <span>
              {motion === "full" ? "完整演出" : "静态亮相"} ·{" "}
              {audio === "muted" ? "静音" : "音效开启示意"}
            </span>
          </figcaption>
        </figure>
      </div>
      <section
        className="utility-panel utility-local"
        aria-labelledby="preview-local-title"
      >
        <header>
          <ShieldCheck size={18} aria-hidden="true" />
          <h2 id="preview-local-title">账号与数据</h2>
          <span>本机演示</span>
        </header>
        <details>
          <summary>
            <Fingerprint size={19} aria-hidden="true" />
            <span>演示身份</span>
            <ChevronDown size={17} aria-hidden="true" />
          </summary>
          <p>当前使用样片的合成账号。正式账号管理在本机正式版。</p>
        </details>
        <details>
          <summary>
            <Database size={19} aria-hidden="true" />
            <span>本机数据</span>
            <ChevronDown size={17} aria-hidden="true" />
          </summary>
          <p>样片进度保存在当前浏览器。正式数据导出和备份在本机正式版。</p>
        </details>
      </section>
    </section>
  );
}
