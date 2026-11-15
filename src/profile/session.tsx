import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { api } from "../api.ts";
import type { PersonalProfile } from "./contracts.ts";
const Context = createContext<{
  profile: PersonalProfile | null;
  error: string;
  reload: () => Promise<void>;
  setProfile: (p: PersonalProfile) => void;
}>({ profile: null, error: "", reload: async () => {}, setProfile: () => {} });
export const useProfile = () => useContext(Context);
export function ProfileSession({
  userId,
  children,
}: {
  userId: string;
  children: ReactNode;
}) {
  const [profile, setProfile] = useState<PersonalProfile | null>(null),
    [error, setError] = useState("");
  async function reload() {
    try {
      setProfile(await api<PersonalProfile>("/profile"));
      setError("");
    } catch (e) {
      setError((e as Error).message);
    }
  }
  useEffect(() => {
    void reload();
  }, [userId]);
  return (
    <Context.Provider value={{ profile, error, reload, setProfile }}>
      {children}
    </Context.Provider>
  );
}
export function ProfileAvatar({
  nickname,
  className = "",
}: {
  nickname: string;
  className?: string;
}) {
  const { profile } = useProfile();
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [profile?.avatarUrl]);
  return (
    <span className={`profile-avatar ${className}`}>
      {profile?.avatarUrl && !failed ? (
        <img src={profile.avatarUrl} alt="" onError={() => setFailed(true)} />
      ) : (
        <span>{(profile?.nickname ?? nickname).slice(0, 1)}</span>
      )}
    </span>
  );
}
