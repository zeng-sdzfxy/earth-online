import { useEffect, useRef, useState, type FormEvent } from "react";
import { api } from "../api.ts";
import { ProfileAvatar, useProfile } from "./session.tsx";
import type { PersonalProfile } from "./contracts.ts";
import type { Dashboard } from "../shared.ts";
import { portraitFileError } from "../ui/portrait-file.ts";
import type { SystemProfile, SystemState } from "../system/contracts.ts";
import AbilityCodex from "../system/AbilityCodex.tsx";
export default function ProfilePage({
  data,
  onChanged,
  editRequested = 0,
}: {
  data: Dashboard;
  onChanged: () => Promise<void>;
  editRequested?: number;
}) {
  const { profile, error, reload, setProfile } = useProfile();
  const [editing, setEditing] = useState(editRequested > 0),
    [nickname, setNickname] = useState(""),
    [bio, setBio] = useState(""),
    [busy, setBusy] = useState(false),
    [notice, setNotice] = useState("");
  const initialized = useRef(false);
  const [system, setSystem] = useState<SystemProfile | null>(null);
  const [assessmentError, setAssessmentError] = useState(false);
  const talent = system?.talent;
  useEffect(() => {
    let active = true;
    void api<SystemState>("/system/state")
      .then((s) => {
        if (active) setSystem(s.profile);
      })
      .catch(() => {
        if (active) setAssessmentError(true);
      });
    return () => {
      active = false;
    };
  }, []);
  useEffect(() => {
    if (profile && !initialized.current) {
      initialized.current = true;
      setNickname(profile.nickname);
      setBio(profile.bio);
    }
  }, [profile]);
  useEffect(() => {
    if (editRequested > 0) {
      if (profile) {
        setNickname(profile.nickname);
        setBio(profile.bio);
      }
      setEditing(true);
    }
  }, [editRequested]);
  useEffect(() => {
    if (profile && !editing) {
      setNickname(profile.nickname);
      setBio(profile.bio);
    }
  }, [profile, editing]);
  function edit() {
    if (profile) {
      setNickname(profile.nickname);
      setBio(profile.bio);
    }
    setEditing(true);
  }
  async function save(e: FormEvent) {
    e.preventDefault();
    if (!profile || busy) return;
    setBusy(true);
    try {
      const p = await api<PersonalProfile>(
        "/profile",
        { revision: profile.revision, nickname, bio },
        "PATCH",
      );
      setProfile(p);
      await onChanged();
      setEditing(false);
      setNotice("个人资料已保存");
    } catch (e) {
      setNotice((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function avatar(file?: File) {
    if (!profile || !file || busy) return;
    const issue = portraitFileError(file);
    if (issue) {
      setNotice(issue);
      return;
    }
    setBusy(true);
    try {
      const data = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result).split(",")[1]);
        reader.onerror = () => reject(new Error("无法读取照片"));
        reader.readAsDataURL(file);
      });
      const p = await api<PersonalProfile>(
        "/profile/avatar",
        { revision: profile.revision, mime: file.type, data },
        "PUT",
      );
      setProfile(p);
      setNotice("头像已保存，刷新后仍保留");
    } catch (e) {
      setNotice((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function remove() {
    if (!profile || busy || !window.confirm("移除已保存头像，恢复昵称头像？"))
      return;
    setBusy(true);
    try {
      setProfile(
        await api<PersonalProfile>(
          "/profile/avatar",
          { revision: profile.revision },
          "DELETE",
        ),
      );
      setNotice("已恢复昵称头像");
    } catch (e) {
      setNotice((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="personal-page">
      <header className="page-heading">
        <div>
          <h1>个人主页</h1>
          <p>身份、荣誉与成长，记录在这里。</p>
        </div>
        <a className="secondary" href="#dashboard">
          返回指挥中心
        </a>
      </header>
      {error && (
        <div role="alert" className="panel">
          {error}
          <button onClick={() => void reload()}>重新加载资料</button>
        </div>
      )}
      {!profile && !error && <p role="status">正在加载个人资料…</p>}
      {profile && (
        <>
          <section className="profile-hero panel">
            <ProfileAvatar nickname={data.user.nickname} className="large" />
            <div>
              <span className="profile-kicker">个人档案</span>
              <h2>{profile.nickname}</h2>
              <p className="profile-bio">
                {profile.bio || "还没有填写个人简介。"}
              </p>
              <span className="profile-meta">
                加入于 {new Date(profile.createdAt).toLocaleDateString("zh-CN")}{" "}
                · {profile.timezone}
              </span>
            </div>
            <div className="profile-level">
              <strong>LV.{data.stats.level}</strong>
              <span>
                {data.stats.levelExp} / {data.stats.nextLevelExp} EXP
              </span>
            </div>
            <button className="primary" onClick={edit} disabled={busy}>
              编辑资料
            </button>
          </section>
          {editing && (
            <section className="panel profile-editor">
              <div className="panel-heading">
                <h2>编辑个人资料</h2>
                <button
                  className="secondary"
                  disabled={busy}
                  onClick={() => {
                    setEditing(false);
                    setNotice("");
                  }}
                >
                  取消编辑
                </button>
              </div>
              <form onSubmit={save}>
                <label>
                  昵称
                  <input
                    value={nickname}
                    maxLength={24}
                    required
                    onChange={(e) => setNickname(e.target.value)}
                    disabled={busy}
                  />
                </label>
                <label>
                  个人简介
                  <textarea
                    aria-label="个人简介"
                    value={bio}
                    maxLength={300}
                    rows={3}
                    onChange={(e) => setBio(e.target.value)}
                    disabled={busy}
                  />
                </label>
                <p>{bio.length}/300 · 时区和注册时间只读</p>
                <div className="profile-edit-actions">
                  <button className="primary" disabled={busy}>
                    保存资料
                  </button>
                  <button
                    className="secondary"
                    type="button"
                    disabled={busy}
                    onClick={() => void reload()}
                  >
                    重新加载服务器资料
                  </button>
                </div>
              </form>
              <div className="profile-photo-row">
                <label className="secondary photo-upload">
                  更换头像
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    aria-label="更换保存的头像"
                    disabled={busy}
                    onChange={(e) => {
                      void avatar(e.target.files?.[0]);
                      e.target.value = "";
                    }}
                  />
                </label>
                {profile.avatarUrl && (
                  <button
                    className="secondary"
                    disabled={busy}
                    onClick={() => void remove()}
                  >
                    恢复昵称头像
                  </button>
                )}
                <p>
                  JPG / PNG /
                  WebP，最大8MB。保存到本机服务器，不发送给AI。头像单独保存。
                </p>
              </div>
            </section>
          )}
          <div className="profile-stat-strip">
            <div>
              <span>系统币</span>
              <strong>{data.stats.coins}</strong>
              <a href="#rewards">奖励商店</a>
            </div>
            <div>
              <span>累计完成</span>
              <strong>{data.stats.totalCompleted}</strong>
              <a href="#tasks">任务系统</a>
            </div>
            <div>
              <span>持续行动</span>
              <strong>{data.stats.streak} 天</strong>
              <a href="#reports">成长报告</a>
            </div>
            <div>
              <span>已获成就</span>
              <strong>
                {data.achievements.filter((a) => a.unlocked).length}
              </strong>
              <a href="#achievements">成就殿堂</a>
            </div>
          </div>
          <section className="panel profile-overview">
            <div className="panel-heading">
              <h2>觉醒天赋</h2>
              <a href="#system">系统成长 →</a>
            </div>
            <h3>{talent?.name ?? "尚未获取天赋档案"}</h3>
            <p className="profile-bio">
              {talent?.description ?? "进入系统成长查看初始化状态和天赋依据。"}
            </p>
          </section>
          <section className="panel profile-overview">
            <div className="panel-heading">
              <h2>个人能力</h2>
              <a href="#growth">查看完整能力与历史 →</a>
            </div>
            {assessmentError && (
              <p role="alert">暂时无法读取初始评估，请刷新重试。</p>
            )}
            <div className="profile-ability-list">
              {data.attributes
                .filter((a) => a.key !== "language" && a.key !== "mindset")
                .map((a) => (
                  <a href="#growth" key={a.key}>
                    <span>{a.name}</span>
                    <strong>
                      <small>当前</small> {a.score ?? "—"}
                    </strong>
                    <small>
                      初始{" "}
                      {system?.initialAbilities?.[a.key]?.score ?? "待评估"}
                    </small>
                    <small>练习 {a.practice} EXP</small>
                  </a>
                ))}
            </div>
          </section>
          <AbilityCodex />
          <section className="panel profile-overview">
            <div className="panel-heading">
              <h2>称号与成就</h2>
              <a href="#achievements">完整荣誉档案 →</a>
            </div>
            <div className="profile-honors">
              {data.achievements
                .filter((a) => a.unlocked)
                .map((a) => (
                  <span key={a.key}>{a.name}</span>
                ))}
              {!data.achievements.some((a) => a.unlocked) && (
                <p>尚未获得成就，从一次行动开始。</p>
              )}
            </div>
            <a href="#system">查看觉醒天赋与系统成长 →</a>
          </section>
        </>
      )}
      {notice && (
        <p role="status" className="profile-notice">
          {notice}
        </p>
      )}
    </div>
  );
}
