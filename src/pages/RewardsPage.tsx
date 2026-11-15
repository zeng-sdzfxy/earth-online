import { Coins, Gift, Plus } from "lucide-react";

import type { PageProps } from "./contracts.ts";
export function RewardsPage({
  data,
  stats,
  user,
  busy,
  sectionTitle,
  dateTime,
  mutate,
  openAssessment,
  setModal,
  period,
  setPeriod,
  navigate,
  logout,
}: PageProps) {
  return (
    <>
      {sectionTitle(
        "奖励商店",
        "用行动积累系统币，为自己兑换一点生活的甜。实物与活动由你自行兑现。",
        <button className="primary" onClick={() => setModal("reward")}>
          <Plus size={17} /> 添加奖励
        </button>,
      )}
      <div className="wallet-banner">
        <Coins size={28} />
        <div>
          <span>当前可用系统币</span>
          <strong>
            {stats.coins}
            <small> COINS</small>
          </strong>
        </div>
      </div>
      <div className="reward-grid">
        {data.rewards.map((reward, i) => (
          <article className="panel reward-card" key={reward.id}>
            <div className={`reward-art art-${i % 3}`}>
              <Gift size={42} />
            </div>
            <h3>{reward.title}</h3>
            <div>
              <span className="price">
                <Coins size={16} />
                {reward.cost}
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
      </div>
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
    </>
  );
}
