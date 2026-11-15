import { useEffect, useRef, useState } from "react";
import { ProfileAvatar, useProfile } from "./session.tsx";
export function ProfileMenu({
  nickname,
  onProfile,
  onEdit,
  onSettings,
  onLogout,
}: {
  nickname: string;
  onProfile: () => void;
  onEdit: () => void;
  onSettings: () => void;
  onLogout: () => void;
}) {
  const [open, setOpen] = useState(false),
    { profile } = useProfile();
  const ref = useRef<HTMLDivElement>(null),
    button = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    const outside = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [open]);
  return (
    <div
      className="profile-menu"
      ref={ref}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          setOpen(false);
          button.current?.focus();
        }
      }}
    >
      <button
        ref={button}
        className="profile-trigger"
        aria-label="打开个人菜单"
        aria-expanded={open}
        aria-controls="profile-popover"
        onClick={() => setOpen(!open)}
      >
        <ProfileAvatar nickname={nickname} />
        <span>{profile?.nickname ?? nickname}</span>
        <span aria-hidden="true">⌄</span>
      </button>
      {open && (
        <div
          id="profile-popover"
          className="profile-popover"
          aria-label="个人菜单"
        >
          {[
            ["个人主页", onProfile],
            ["编辑资料", onEdit],
            ["系统设置", onSettings],
            ["退出登录", onLogout],
          ].map(([name, fn]) => (
            <button
              key={String(name)}
              onClick={() => {
                setOpen(false);
                (fn as () => void)();
              }}
            >
              {String(name)}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
