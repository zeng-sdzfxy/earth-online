import { useState } from "react";
import { coreTalents } from "../system/host-panel.ts";
import { createPreviewState, previewStats } from "./progress.ts";
import "./host-profile.css";

const abilities = coreTalents();
const initial = previewStats(createPreviewState());
const gameFields = [
  { key: "level", label: "等级" },
  { key: "exp", label: "成长经验" },
  { key: "coins", label: "系统币" },
  { key: "fragments", label: "信号碎片" },
] as const;

function readScores(key: string): Record<string, number> {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(key) ?? "null");
    if (!stored || typeof stored !== "object") return {};
    return Object.fromEntries(
      Object.entries(stored).filter(
        ([name, score]) =>
          abilities.some((ability) => ability.key === name) &&
          typeof score === "number" &&
          Number.isInteger(score) &&
          score >= 0 &&
          score <= 100,
      ),
    );
  } catch {
    return {};
  }
}

export default function HostProfile({
  storageKey,
  stats,
}: {
  storageKey: string;
  stats: ReturnType<typeof previewStats>;
}) {
  const [scores, setScores] = useState(() => readScores(storageKey));
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState("");

  return (
    <div className="host-profile">
      <section
        className="panel host-profile-section"
        aria-labelledby="host-personal-stats"
      >
        <div className="host-profile-heading">
          <h2 id="host-personal-stats">个人数值</h2>
          <span>游戏进度</span>
        </div>
        <dl className="host-game-values">
          {gameFields.map(({ key, label }) => (
            <div key={key}>
              <dt>{label}</dt>
              <dd>
                <strong>{stats[key]}</strong>
                <small>初始 {initial[key]}</small>
              </dd>
            </div>
          ))}
        </dl>
      </section>
      <section
        className="panel host-profile-section"
        aria-labelledby="host-initial-abilities"
      >
        <div className="host-profile-heading">
          <div>
            <h2 id="host-initial-abilities">初始能力</h2>
            <p>宿主自评，满分 100。完成任务会增加游戏经验。</p>
          </div>
          <button
            type="button"
            className="quiet"
            aria-expanded={editing}
            onClick={() => {
              setEditing(!editing);
              setError("");
            }}
          >
            {editing
              ? "取消编辑"
              : Object.keys(scores).length
                ? "修正初始数值"
                : "记录初始数值"}
          </button>
        </div>
        {editing ? (
          <form
            className="host-core-form"
            onSubmit={(event) => {
              event.preventDefault();
              const values = new FormData(event.currentTarget);
              const next = Object.fromEntries(
                abilities.flatMap(({ key }) => {
                  const value = values.get(key);
                  return value === "" ? [] : [[key, Number(value)]];
                }),
              );
              try {
                localStorage.setItem(storageKey, JSON.stringify(next));
              } catch {
                setError("浏览器未能保存数值，请重试。");
                return;
              }
              setScores(next);
              setEditing(false);
            }}
          >
            <p>按当前情况填写 0–100 的整数，不确定的项目可以留空。</p>
            <div className="host-core-values">
              {abilities.map(({ key, name }) => (
                <label key={key}>
                  {name}
                  <input
                    name={key}
                    type="number"
                    min={0}
                    max={100}
                    step={1}
                    defaultValue={scores[key] ?? ""}
                  />
                </label>
              ))}
            </div>
            {error && <p role="alert">{error}</p>}
            <button type="submit" className="primary">
              保存初始数值
            </button>
          </form>
        ) : (
          <dl className="host-core-values">
            {abilities.map(({ key, name }) => (
              <div className="host-core-score" key={key}>
                <dt>{name}</dt>
                <dd>
                  {scores[key] === undefined ? (
                    <small>待填写</small>
                  ) : (
                    <>
                      <strong>{scores[key]}</strong>
                      <meter
                        min={0}
                        max={100}
                        value={scores[key]}
                        aria-label={name}
                      />
                    </>
                  )}
                </dd>
              </div>
            ))}
          </dl>
        )}
      </section>
    </div>
  );
}
