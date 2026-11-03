import { Check, LoaderCircle } from "lucide-react";
import type { Dispatch, FormEvent, SetStateAction } from "react";
import { type Dashboard } from "../shared.ts";
import { Modal } from "../ui/components.tsx";
export function WorkspaceModal({
  data,
  modal,
  busy,
  closeModal,
  submitModal,
  assessment,
  setAssessment,
}: {
  data: Dashboard;
  modal: "reward" | "assessment";
  busy: boolean;
  closeModal: () => void;
  submitModal: (event: FormEvent<HTMLFormElement>) => Promise<void>;
  assessment: Record<string, number>;
  setAssessment: Dispatch<SetStateAction<Record<string, number>>>;
}) {
  return (
    <Modal
      title={
        {
          reward: "添加我的奖励",
          assessment: "记录能力自评",
        }[modal]
      }
      onClose={closeModal}
    >
      <form onSubmit={submitModal}>
        {modal === "reward" && (
          <>
            <label>
              奖励名称
              <input
                name="title"
                required
                maxLength={160}
                placeholder="例如：一个自由安排的下午"
              />
            </label>
            <label>
              所需系统币
              <input
                name="cost"
                type="number"
                required
                min={1}
                max={100000}
                defaultValue={50}
              />
            </label>
            <p className="form-hint">
              兑换会扣除系统币并保存历史，实物与活动由你自己安排。
            </p>
          </>
        )}
        {modal === "assessment" && (
          <>
            <p className="form-hint">
              按当前感受填写
              0–100。只保存你修改的项；留空表示暂不评估。这是自评，不是客观能力检测。
            </p>
            <div className="assessment-fields">
              {data.attributes
                .filter((a) => a.active !== false)
                .map((a) => (
                  <label key={a.key}>
                    {a.name}
                    {a.builtin === false && (
                      <small>
                        私有手动 · 定义v{a.definitionVersion} · {a.method}
                      </small>
                    )}
                    <input
                      aria-label={a.name}
                      type="number"
                      min={0}
                      max={100}
                      step={1}
                      placeholder={
                        a.score === null ? "待评估" : String(a.score)
                      }
                      value={assessment[a.key] ?? ""}
                      onChange={(e) => {
                        const value = e.target.value;
                        setAssessment((previous) => {
                          const next = { ...previous };
                          if (value === "") delete next[a.key];
                          else next[a.key] = Number(value);
                          return next;
                        });
                      }}
                    />
                  </label>
                ))}
            </div>
          </>
        )}
        <div className="modal-actions">
          <button
            type="button"
            className="secondary"
            onClick={closeModal}
            disabled={busy}
          >
            取消
          </button>
          <button
            className="primary"
            disabled={
              busy ||
              (modal === "assessment" && !Object.keys(assessment).length)
            }
          >
            {busy ? (
              <LoaderCircle className="spin" size={16} />
            ) : (
              <Check size={16} />
            )}
            保存
            {modal === "assessment" ? "自评" : "奖励"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
