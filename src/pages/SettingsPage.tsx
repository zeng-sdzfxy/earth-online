import { ResetAccountPanel } from "./ResetAccountPanel.tsx";
import { UsagePanel } from "../ai/UsagePanel.tsx";
import { ArrowDownToLine, LogOut, ShieldCheck } from "lucide-react";
import { MemoryPanel } from "../memory/MemoryPanel.tsx";

import type { PageProps } from "./contracts.ts";
export function SettingsPage({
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
        "你的空间，你来掌控。",
        "保留成长记录的所有权，也保留自己的节奏。",
      )}
      <section className="panel settings-panel">
        <div className="setting-row">
          <div>
            <h3>宿主档案</h3>
            <p>
              {user.nickname} · {user.timezone}
            </p>
          </div>
          <span className="tag">单用户空间</span>
        </div>
        <div className="setting-row">
          <div>
            <h3>导出个人数据</h3>
            <p>
              下载目标、任务、成长流水、自评、成就与兑换记录。不包含密码和登录凭证。
            </p>
          </div>
          <a className="secondary" href="/api/export" download>
            <ArrowDownToLine size={17} /> 导出 JSON
          </a>
        </div>
        <div className="setting-row">
          <div>
            <h3>完整备份与恢复</h3>
            <p>
              完整备份由本机管理命令加密保存。恢复到新目录，保留原密码和历史，不包含模型密钥；JSON
              导出不能代替完整备份。恢复前请先检查备份，当前空间不会被覆盖。
            </p>
          </div>
          <span className="tag">本机管理</span>
        </div>
        <div className="setting-row">
          <div>
            <h3>AI 与桌宠</h3>
            <p>
              系统提供能力评估与任务；白龙少女支持对话与本机语音，可从任务面板申请发布和调整。
            </p>
          </div>
          <span className="tag">本机助手</span>
        </div>
        <div className="setting-row">
          <div>
            <h3>当前版本</h3>
            <p>Earth Online · 核心成长系统 0.1.0</p>
          </div>
          <ShieldCheck size={21} />
        </div>
        <div className="setting-row">
          <div>
            <h3>退出登录</h3>
            <p>数据保留在服务器，下次登录继续成长。</p>
          </div>
          <button className="secondary" onClick={logout}>
            <LogOut size={16} /> 退出登录
          </button>
        </div>
      </section>
      <ResetAccountPanel
        onReset={() => {
          location.hash = "system";
          location.reload();
        }}
      />
      <UsagePanel />
      <MemoryPanel />
    </>
  );
}
