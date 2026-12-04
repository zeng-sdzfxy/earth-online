import { Coins, Disc3, Gift, Plus, Store } from "lucide-react";
import { useState } from "react";
import vault from "../awakening-preview/assets/exchange-vault.webp";
import "../awakening-preview/preview-exchange.css";

import type { PageProps } from "./contracts.ts";
export function RewardsPage({
  data,
  stats,
  busy,
  dateTime,
  mutate,
  setModal,
}: PageProps) {
  const [filter, setFilter] = useState<"全部" | "可兑换" | "兑换记录">("全部");
  const rewards =
    filter === "可兑换"
      ? data.rewards.filter((item) => item.cost <= stats.coins)
      : data.rewards;
  return (
    <section className="preview-exchange formal-exchange">
      <header className="exchange-banner">
        <img src={vault} alt="" className="exchange-banner-art" />
        <div className="exchange-banner-copy">
          <div className="eyebrow">
            <Store size={15} /> 个人兑换
          </div>
          <h1>奖励商店</h1>
          <p>用系统币兑换给自己准备的奖励。</p>
        </div>
        <div className="exchange-balance">
          <span>可用余额</span>
          <strong>
            <Coins size={18} /> {stats.coins}
          </strong>
          <small>系统币</small>
        </div>
      </header>
      <div className="exchange-categories" role="group" aria-label="奖励分类">
        {(["全部", "可兑换", "兑换记录"] as const).map((label) => (
          <button
            type="button"
            key={label}
            aria-pressed={filter === label}
            onClick={() => setFilter(label)}
          >
            {label}
          </button>
        ))}
        <button
          type="button"
          className="secondary"
          onClick={() => setModal("reward")}
        >
          <Plus size={16} /> 添加奖励
        </button>
      </div>
      {filter !== "兑换记录" && (
        <div className="exchange-catalog">
          {rewards.map((reward, index) => (
            <article
              className="exchange-item"
              data-accent={["amber", "blue", "violet", "jade"][index % 4]}
              key={reward.id}
            >
              <div className="exchange-item-illustration" aria-hidden="true">
                <Disc3 className="exchange-item-dial" strokeWidth={0.45} />
                <span className="exchange-item-object">
                  <Gift size={39} strokeWidth={1.45} />
                </span>
              </div>
              <div className="exchange-item-copy">
                <h2>{reward.title}</h2>
                <span className="exchange-cost">
                  <Coins size={15} /> {reward.cost} 系统币
                </span>
                <button
                  className="secondary"
                  disabled={busy || stats.coins < reward.cost}
                  onClick={() => {
                    if (
                      window.confirm(
                        `使用 ${reward.cost} 系统币兑换「${reward.title}」？兑换后会记录消费。`,
                      )
                    )
                      void mutate(
                        `/rewards/${reward.id}/redeem`,
                        { requestKey: crypto.randomUUID() },
                        "兑换成功，记得兑现给自己的奖励！",
                      );
                  }}
                >
                  {stats.coins >= reward.cost ? "兑换奖励" : "继续积累"}
                </button>
              </div>
            </article>
          ))}
          {!rewards.length && (
            <p>
              {filter === "可兑换"
                ? "当前余额还不足以兑换奖励。"
                : "还没有添加奖励。"}
            </p>
          )}
        </div>
      )}
      {filter === "兑换记录" && (
        <section className="panel history-panel">
          <div className="panel-heading">
            <h2>兑换记录</h2>
            <span className="muted">{data.redemptions.length} 次</span>
          </div>
          {data.redemptions.length ? (
            data.redemptions.map((r) => (
              <div className="history-row" key={r.id}>
                <Gift size={18} />
                <strong>{r.title}</strong>
                <span>{dateTime(r.created_at)}</span>
                <b>−{r.cost}</b>
              </div>
            ))
          ) : (
            <p className="muted centered padding">你的第一次奖励，正在路上。</p>
          )}
        </section>
      )}
    </section>
  );
}
