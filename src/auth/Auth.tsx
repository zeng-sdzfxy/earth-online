import {
  ArrowRight,
  LoaderCircle,
  LockKeyhole,
  Rocket,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { lazy, Suspense, useState, type FormEvent } from "react";
import { api } from "../api.ts";

import { Brand, Progress } from "../ui/components.tsx";
const LoginWorld = lazy(() => import("./LoginWorld.tsx"));
export function Auth({
  initialized,
  requiresSetupToken,
  onReady,
}: {
  initialized: boolean;
  requiresSetupToken: boolean;
  onReady: () => void;
}) {
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [awakening, setAwakening] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [capsLock, setCapsLock] = useState(false);
  const [moving, setMoving] = useState(
    () => !matchMedia("(prefers-reduced-motion: reduce)").matches,
  );
  const demo =
    ["127.0.0.1", "localhost"].includes(location.hostname) &&
    location.port === "3102";
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setPending(true);
    setError("");
    try {
      if (!initialized && form.get("password") !== form.get("confirm"))
        throw new Error("两次输入的密码不一致");
      await api(
        initialized ? "/auth/login" : "/auth/setup",
        initialized
          ? { password: form.get("password") }
          : {
              nickname: form.get("nickname"),
              password: form.get("password"),
              timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
              attributes: {},
              setupToken: form.get("setupToken") || undefined,
            },
      );
      if (!initialized) {
        setAwakening(true);
        window.setTimeout(onReady, 1400);
      } else onReady();
    } catch (error) {
      setError((error as Error).message);
      setPending(false);
    }
  }
  return (
    <div
      className={`auth-page auth-gateway ${moving ? "is-moving" : "is-still"}`}
    >
      <div className="auth-brand">
        <Brand />
      </div>
      <button className="gateway-motion" onClick={() => setMoving(!moving)}>
        {moving ? "暂停动态效果" : "开启动效"}
      </button>
      <div className="auth-story">
        <div className="eyebrow">EARTH ONLINE · 个人世界接入</div>
        <h1>
          此身入局。
          <br />
          <span>万象，由你开启。</span>
        </h1>
        <p>
          让每一次真实行动，成为你的修行。
          <br />
          你的主线，仍在继续。
        </p>
        <Suspense
          fallback={
            <div className="world-loading" aria-hidden="true">
              ✧
            </div>
          }
        >
          <LoginWorld moving={moving} />
        </Suspense>
        <div className="gateway-seal" aria-hidden="true">
          天行有常 · 生生不息
        </div>
        <div className="auth-principles">
          <span>
            <ShieldCheck size={16} /> 独属于你的成长世界
          </span>
          <span>记录 · 觉醒 · 进阶</span>
        </div>
      </div>
      <div className="auth-form-wrap">
        <div className="auth-form">
          {awakening ? (
            <div className="awakening">
              <Sparkles size={42} />
              <h2>宿主档案已建立</h2>
              <p>接下来完成宿主问答，开启天赋觉醒。</p>
              <Progress value={100} />
              <span className="muted">正在进入指挥中心…</span>
            </div>
          ) : (
            <>
              <span className="status-pill">
                <i /> {demo ? "独立演示空间" : "个人成长空间"}
              </span>
              <h2>{initialized ? "欢迎归来，宿主" : "建立你的初始档案"}</h2>
              <p className="muted">
                {initialized
                  ? "验证身份，续写你的现实主线。"
                  : "不需要完美的起点。先给自己一个开始。"}
              </p>
              {demo && (
                <div className="demo-entry">
                  <strong>这里是技能演示，不是你的正式账号。</strong>
                  <p>
                    演示密码：<code>Skill-preview-2026</code>
                  </p>
                  <a href="http://127.0.0.1:3000/#system">
                    返回我的正式空间 <ArrowRight size={14} />
                  </a>
                </div>
              )}
              <form onSubmit={submit}>
                {!initialized && (
                  <label>
                    宿主昵称
                    <input
                      name="nickname"
                      placeholder="你希望被如何称呼？"
                      required
                      maxLength={24}
                      autoComplete="nickname"
                    />
                  </label>
                )}
                <label>
                  访问密码
                  <input
                    name="password"
                    type={showPassword ? "text" : "password"}
                    onKeyUp={(e) => setCapsLock(e.getModifierState("CapsLock"))}
                    onBlur={() => setCapsLock(false)}
                    minLength={initialized ? 1 : 10}
                    maxLength={128}
                    required
                    placeholder={
                      initialized ? "输入你的密码" : "至少 10 位，请妥善保存"
                    }
                    autoComplete={
                      initialized ? "current-password" : "new-password"
                    }
                  />
                </label>
                <div className="password-tools">
                  <button
                    type="button"
                    aria-pressed={showPassword}
                    onClick={() => setShowPassword(!showPassword)}
                  >
                    {showPassword ? "隐藏密码" : "显示密码"}
                  </button>
                  {capsLock && <span role="status">大写锁定已开启</span>}
                </div>
                {!initialized && (
                  <label>
                    确认密码
                    <input
                      name="confirm"
                      type="password"
                      required
                      placeholder="再次输入密码"
                      autoComplete="new-password"
                    />
                  </label>
                )}
                {!initialized && requiresSetupToken && (
                  <label>
                    服务器初始化口令
                    <input
                      name="setupToken"
                      type="password"
                      required
                      autoComplete="off"
                      placeholder="部署时配置的 SETUP_TOKEN"
                    />
                  </label>
                )}
                {error && (
                  <p className="form-error" role="alert">
                    {error}
                    {demo && "。此处请使用演示密码，或返回正式空间。"}
                  </p>
                )}
                <button className="primary wide" disabled={pending}>
                  {pending ? (
                    <LoaderCircle className="spin" size={18} />
                  ) : (
                    <Rocket size={18} />
                  )}
                  {initialized ? "进入指挥中心" : "启动我的成长旅程"}
                </button>
              </form>
              <p className="auth-note">
                <LockKeyhole size={14} />{" "}
                {initialized
                  ? "成长数据保存在当前服务器。"
                  : "当前版本为单用户系统。能力自评可在进入后完成。"}
              </p>
            </>
          )}
        </div>
      </div>
      <footer>
        EARTH ONLINE / 人生无读档，成长有回响{" "}
        <span>以现实行动，点亮你的世界。</span>
      </footer>
    </div>
  );
}
