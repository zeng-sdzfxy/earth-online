import {
  BadgeCheck,
  ChevronDown,
  ChevronsUp,
  CircleDollarSign,
  Gem,
  LockKeyhole,
  Plus,
  RotateCcw,
  Shield,
  Zap,
} from "lucide-react";
import {
  PREVIEW_TITLES,
  previewStats,
  previewTaskReward,
  previewTitles,
  type PreviewState,
} from "./progress.ts";
import { TitleBadge } from "./TitleBadge.tsx";
import "./preview-rewards.css";

export type RewardBreakdown = ReturnType<typeof previewTaskReward>;
export type TaskReceipt = {
  id: number;
  undo: boolean;
  title: string;
  reward: RewardBreakdown;
  nextLevel: number | null;
  previousLevel?: number;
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
              <TitleBadge id={bonus.titleId} size={17} />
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

export function TitleUnlocks({ ids }: { ids: string[] }) {
  const titles = PREVIEW_TITLES.filter(
    (title) => ids.includes(title.id) || ids.includes(title.name),
  );
  if (!titles.length) return null;
  return (
    <div className="receipt-title-seals" role="group" aria-label="新称号">
      {titles.map((title) => (
        <div className="receipt-title-seal" key={title.id}>
          <TitleBadge id={title.id} size={43} />
          <div>
            <small>新称号</small>
            <strong>{title.name}</strong>
          </div>
        </div>
      ))}
    </div>
  );
}

function ReceiptPromotion({
  previous,
  level,
}: {
  previous: number;
  level: number;
}) {
  const firstOpened = previous + 1;
  const slotNotice =
    firstOpened === level
      ? "开放第 " + level + " 个佩戴位"
      : "开放第 " + firstOpened + "–" + level + " 个佩戴位";
  return (
    <div className="receipt-promotion">
      <div className="receipt-promotion-level">
        <ChevronsUp size={19} aria-hidden="true" />
        <strong>晋升 Lv.{level}</strong>
      </div>
      <span>{slotNotice}</span>
      <div className="receipt-promotion-slots" aria-hidden="true">
        {Array.from({ length: 5 }, (_, index) => {
          const slot = index + 1;
          const status =
            slot > level ? "locked" : slot <= previous ? "open" : "new";
          return (
            <i key={slot} data-state={status}>
              {status === "locked" ? (
                <LockKeyhole size={12} />
              ) : (
                String(slot).padStart(2, "0")
              )}
            </i>
          );
        })}
      </div>
    </div>
  );
}

export function RewardReceipt({ receipt }: { receipt: TaskReceipt }) {
  const sign = receipt.undo ? "−" : "+";
  const level = receipt.undo ? null : receipt.nextLevel;
  const titles = receipt.undo ? [] : receipt.newTitles;
  return (
    <aside
      className="reward-receipt"
      data-kind={
        receipt.undo ? "undo" : level === null ? "normal" : "promotion"
      }
      role="status"
      key={receipt.id}
    >
      <div className="receipt-head">
        {receipt.undo ? (
          <RotateCcw size={18} aria-hidden="true" />
        ) : (
          <BadgeCheck size={19} aria-hidden="true" />
        )}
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
      {level !== null && (
        <ReceiptPromotion
          previous={receipt.previousLevel ?? level - 1}
          level={level}
        />
      )}
      <TitleUnlocks ids={titles} />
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
            <span className="rack-slot-emblem">
              {equipped[index] ? (
                <TitleBadge id={equipped[index].id} size={31} />
              ) : index >= stats.titleSlots ? (
                <LockKeyhole size={17} aria-hidden="true" />
              ) : (
                <Plus size={18} aria-hidden="true" />
              )}
            </span>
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
            <div className="title-option-identity">
              <TitleBadge id={title.id} size={43} />
              <div>
                <h3>{title.name}</h3>
                <small>{title.reason}</small>
              </div>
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
