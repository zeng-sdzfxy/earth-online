import {
  ChevronDown,
  CircleDollarSign,
  Gem,
  Shield,
  Sparkles,
  Zap,
} from "lucide-react";
import {
  previewStats,
  previewTaskReward,
  previewTitles,
  type PreviewState,
} from "./progress.ts";
import "./preview-rewards.css";

export type RewardBreakdown = ReturnType<typeof previewTaskReward>;
export type TaskReceipt = {
  id: number;
  undo: boolean;
  title: string;
  reward: RewardBreakdown;
  nextLevel: number | null;
  newTitles: string[];
};

export function RewardPills({ reward }: { reward: RewardBreakdown }) {
  return (
    <span className="reward-pills">
      <span>
        <Zap size={12} /> +{reward.exp} EXP
      </span>
      <span>
        <CircleDollarSign size={12} /> +{reward.coins} 系统币
      </span>
      {reward.fragments > 0 && (
        <span>
          <Gem size={12} /> +{reward.fragments} 信号碎片
        </span>
      )}
    </span>
  );
}

export function RewardDetails({ reward }: { reward: RewardBreakdown }) {
  return (
    <details className="reward-details">
      <summary>
        <span>+{reward.exp} EXP</span> <ChevronDown size={12} />
        <span className="visually-hidden">奖励明细</span>
      </summary>
      <RewardPills reward={reward} />
      {reward.bonuses.length > 0 ? (
        <ul>
          {reward.bonuses.map((bonus) => (
            <li key={bonus.titleId}>
              <strong>{bonus.title}</strong>
              <span>
                {[
                  bonus.exp ? "+" + bonus.exp + " EXP" : "",
                  bonus.coins ? "+" + bonus.coins + " 系统币" : "",
                  bonus.fragments ? "+" + bonus.fragments + " 信号碎片" : "",
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p>可在档案佩戴适用的称号，获得对应任务加成。</p>
      )}
    </details>
  );
}

export function RewardReceipt({ receipt }: { receipt: TaskReceipt }) {
  const sign = receipt.undo ? "−" : "+";
  return (
    <aside
      className={"reward-receipt " + (receipt.undo ? "receipt-undo" : "")}
      role="status"
      key={receipt.id}
    >
      <div className="receipt-head">
        <Sparkles size={20} />
        <div>
          <strong>
            {receipt.undo ? "已撤销 · 奖励已扣回" : "任务完成 · 奖励到账"}
          </strong>
          <span>{receipt.title}</span>
        </div>
      </div>
      <div className="receipt-values">
        <span>
          <Zap size={15} />
          <b>
            {sign}
            {receipt.reward.exp}
          </b>
          <small>EXP</small>
        </span>
        <span>
          <CircleDollarSign size={15} />
          <b>
            {sign}
            {receipt.reward.coins}
          </b>
          <small>系统币</small>
        </span>
        {receipt.reward.fragments > 0 && (
          <span>
            <Gem size={15} />
            <b>
              {sign}
              {receipt.reward.fragments}
            </b>
            <small>信号碎片</small>
          </span>
        )}
      </div>
      {receipt.nextLevel !== null && (
        <p className="receipt-level">
          <Sparkles size={14} /> 晋升 Lv.{receipt.nextLevel} · 开放第{" "}
          {receipt.nextLevel} 个佩戴位
        </p>
      )}
      {receipt.newTitles.length > 0 && (
        <p>
          <Shield size={13} /> 新称号 · {receipt.newTitles.join("、")}
        </p>
      )}
    </aside>
  );
}

export function TitleRack({
  state,
  onToggle,
}: {
  state: PreviewState;
  onToggle: (id: string, equipped: boolean) => void;
}) {
  const stats = previewStats(state);
  const titles = previewTitles(state);
  const equipped = titles.filter((title) => title.equipped);
  return (
    <section className="panel title-rack">
      <div className="section-head">
        <h2>
          <Shield size={18} /> 称号
        </h2>
        <span className="stage-tag">
          已佩戴 {equipped.length} / {stats.titleSlots}
        </span>
      </div>
      <ol className="slot-list" aria-label="称号佩戴位">
        {Array.from({ length: 5 }, (_, index) => (
          <li
            key={index}
            data-state={
              index >= stats.titleSlots
                ? "locked"
                : equipped[index]
                  ? "equipped"
                  : "open"
            }
          >
            <b>{String(index + 1).padStart(2, "0")}</b>
            <span>
              {equipped[index]?.name ??
                (index >= stats.titleSlots
                  ? "Lv." + (index + 1) + " 开放"
                  : "可佩戴")}
            </span>
          </li>
        ))}
      </ol>
      <p>
        {stats.nextLevelExp === null
          ? "五个佩戴位已开放。"
          : "累计 " + stats.nextLevelExp + " EXP 开放下一个佩戴位。"}
      </p>
      <div className="title-grid">
        {titles.map((title) => (
          <article
            className="title-option"
            key={title.id}
            data-earned={title.unlocked}
          >
            <div>
              <h3>{title.name}</h3>
              <small>{title.reason}</small>
            </div>
            <button
              className="quiet"
              disabled={
                !title.unlocked ||
                (!title.equipped && equipped.length >= stats.titleSlots)
              }
              onClick={() => onToggle(title.id, !title.equipped)}
              aria-label={
                title.equipped ? "摘下" + title.name : "佩戴" + title.name
              }
            >
              {title.equipped ? "摘下" : title.unlocked ? "佩戴" : "未获得"}
            </button>
            <p>{title.effect}</p>
          </article>
        ))}
      </div>
    </section>
  );
}
