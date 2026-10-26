import { useEffect, useRef, useState, type FormEvent } from "react";
import { AlertTriangle, LoaderCircle, RotateCcw } from "lucide-react";
import { api } from "../api.ts";
import { ConfirmDialog } from "../ui/ConfirmDialog.tsx";
import "./reset-account.css";

const warning =
  "重置后所有天赋、等级、任务记录、系统币、成就、聊天、长期记忆及关联历史将永久清空，且无法恢复。所有设备将退出原账号。";
export function ResetAccountPanel({ onReset }: { onReset: () => void }) {
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [prepared, setPrepared] = useState<{
    token: string;
    expiresAt: string;
  } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [cleared, setCleared] = useState(false);
  const lock = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      if (timer.current) clearTimeout(timer.current);
    };
  }, []);
  const cancel = () => {
    if (lock.current) return;
    setPrepared(null);
    setPassword("");
    setConfirmation("");
    setError("");
    setOpen(false);
  };
  async function prepare(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError("");
    try {
      const value = await api<{ token: string; expiresAt: string }>(
        "/account/reset/prepare",
        { password, confirmation },
      );
      if (alive.current) {
        setPassword("");
        setPrepared(value);
      }
    } catch (e) {
      if (alive.current) setError((e as Error).message);
    } finally {
      lock.current = false;
      if (alive.current) setBusy(false);
    }
  }
  async function commit() {
    if (lock.current || !prepared) return;
    lock.current = true;
    setBusy(true);
    setError("");
    try {
      await api("/account/reset/commit", {
        token: prepared.token,
        confirmation: "重新觉醒",
      });
      if (alive.current) {
        setPrepared(null);
        setCleared(true);
        // Only successful server deletion starts the clear animation. A reload
        // returns to actual registration; it never invents capability scores.
        timer.current = setTimeout(
          onReset,
          matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 900,
        );
      }
    } catch (e) {
      if (alive.current) {
        setError((e as Error).message);
        setPrepared(null);
      }
    } finally {
      lock.current = false;
      if (alive.current) setBusy(false);
    }
  }
  return (
    <section
      className="panel reset-account-panel"
      aria-label="注销账号与重新觉醒"
    >
      <div className="setting-row">
        <div>
          <h3>
            <RotateCcw size={17} /> 注销账号·重新觉醒
          </h3>
          <p>清除当前宿主档案，重新建立账号并进入初始觉醒流程。</p>
        </div>
        <button
          className="secondary reset-danger"
          disabled={busy || cleared}
          onClick={() => {
            setOpen(true);
            setError("");
          }}
        >
          重新觉醒
        </button>
      </div>
      {open && !cleared && (
        <form className="reset-verification" onSubmit={(e) => void prepare(e)}>
          <p className="reset-warning">
            <AlertTriangle size={18} />
            <span>
              【警告】{warning}是否确认重新觉醒？建议先导出数据或保存完整备份。
            </span>
          </p>
          <p className="muted small-text">
            第一步验证原密码；第二步将再次确认，验证本身不会清除数据。
          </p>
          <label>
            原账号密码
            <input
              type="password"
              autoComplete="current-password"
              required
              maxLength={128}
              value={password}
              disabled={busy || !!prepared}
              onChange={(e) => setPassword(e.target.value)}
            />
          </label>
          <label>
            输入「重新觉醒」确认范围
            <input
              autoComplete="off"
              required
              maxLength={20}
              value={confirmation}
              disabled={busy || !!prepared}
              onChange={(e) => setConfirmation(e.target.value)}
            />
          </label>
          <div className="reset-actions">
            <button
              type="button"
              className="secondary"
              disabled={busy}
              onClick={cancel}
            >
              取消
            </button>
            <button
              type="submit"
              className="secondary reset-danger"
              disabled={
                busy || !!prepared || !password || confirmation !== "重新觉醒"
              }
            >
              {busy && <LoaderCircle size={16} className="spin" />}
              验证密码，继续确认
            </button>
          </div>
        </form>
      )}
      {error && (
        <p role="alert" className="reset-error">
          {error}{" "}
          若请求中断，请先刷新核对账号状态，再决定是否重新验证；不要反复提交。
        </p>
      )}
      {prepared && (
        <ConfirmDialog
          title="最终确认：注销账号·重新觉醒"
          confirmLabel="永久清空并重新觉醒"
          busy={busy}
          onCancel={cancel}
          onConfirm={() => void commit()}
        >
          <p>【警告】{warning}</p>
          <p>
            密码已验证，确认有效期 60
            秒。点击下方按钮后才会执行清除；取消将保留全部记录。
          </p>
        </ConfirmDialog>
      )}
      {cleared && (
        <div role="status" className="reset-cleared">
          <span>【叮！旧宿主档案已清除】</span>
          <strong>正在返回初始觉醒入口……</strong>
          <button className="text-button" type="button" onClick={onReset}>
            进入初始觉醒
          </button>
        </div>
      )}
    </section>
  );
}
