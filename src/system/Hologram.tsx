import { ProfileAvatar, useProfile } from "../profile/session.tsx";
import type { HologramProps } from "./HologramView.tsx";
export default function Hologram(_props: HologramProps) {
  const { profile } = useProfile();
  return (
    <div className="system-profile-link">
      <ProfileAvatar nickname={profile?.nickname ?? "我"} className="large" />
      <h3>{profile?.nickname ?? "个人档案"}</h3>
      <p>天赋与能力由真实记录积累，头像可在个人主页管理。</p>
      <a className="secondary" href="#profile">
        打开个人主页
      </a>
    </div>
  );
}
