import { useEffect, useRef, useState } from "react";
import { portraitFileError } from "./portrait-file.ts";
import "./destiny-portrait.css";
export default function DestinyPortrait() {
  const [photo, setPhoto] = useState("");
  const [error, setError] = useState("");
  const current = useRef("");
  const generation = useRef(0);
  useEffect(
    () => () => {
      generation.current++;
      if (current.current) URL.revokeObjectURL(current.current);
    },
    [],
  );
  async function select(file?: File) {
    if (!file) return;
    const issue = portraitFileError(file);
    if (issue) {
      setError(issue);
      return;
    }
    const id = ++generation.current;
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.src = url;
    try {
      await image.decode();
      if (id !== generation.current) {
        URL.revokeObjectURL(url);
        return;
      }
      if (current.current) URL.revokeObjectURL(current.current);
      current.current = url;
      setPhoto(url);
      setError("");
    } catch {
      URL.revokeObjectURL(url);
      if (id === generation.current)
        setError("无法读取这张照片，请选择有效图片。");
    }
  }
  return (
    <section className="destiny-portrait" aria-label="天命命盘">
      <div className="destiny-disc" aria-hidden="true">
        <i />
        <i />
        <span>乾 · 坤 · 巽 · 震 · 坎 · 离 · 艮 · 兑</span>
      </div>
      <div className="destiny-portrait-art">
        {photo ? (
          <img src={photo} alt="本人选择的本机展示照片" />
        ) : (
          <div className="destiny-seal">
            <span>天</span>
            <span>命</span>
            <small>以行动 · 写命途</small>
          </div>
        )}
      </div>
      <div className="destiny-photo-controls">
        <label>
          选择照片
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            aria-label="选择本机展示照片"
            onChange={(e) => {
              void select(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
        </label>
        {photo && (
          <button
            onClick={() => {
              generation.current++;
              URL.revokeObjectURL(current.current);
              current.current = "";
              setPhoto("");
            }}
          >
            恢复命盘
          </button>
        )}
      </div>
      <p>照片仅在当前视图展示，不上传、不发给 AI；刷新或离开后需重选。</p>
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
