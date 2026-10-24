import { useCallback, useEffect, useRef, useState } from "react";
import { api, ApiError } from "./api.ts";
import type { Dashboard, User } from "./shared.ts";
export function useWorkspace() {
  const [auth, setAuth] = useState<{
    initialized: boolean;
    user: User | null;
    requiresSetupToken: boolean;
  } | null>(null);
  const [data, setData] = useState<Dashboard | null>(null);
  const [loadError, setLoadError] = useState("");
  const [toast, setToast] = useState<{ text: string; error: boolean } | null>(
    null,
  );
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const refresh = useCallback(async () => {
    try {
      setData(await api<Dashboard>("/dashboard"));
      setLoadError("");
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        setAuth((a) => a && { ...a, user: null });
        setData(null);
      } else throw error;
    }
  }, []);
  const load = useCallback(async () => {
    try {
      const status = await api<NonNullable<typeof auth>>("/auth/status");
      setAuth(status);
      if (status.user) await refresh();
      setLoadError("");
    } catch (error) {
      setLoadError((error as Error).message || "无法连接服务器");
    }
  }, [refresh]);
  useEffect(() => {
    void load();
  }, [load]);
  useEffect(() => {
    if (!auth?.user) return;
    const timer = setInterval(() => {
      if (!document.hidden && !busyRef.current) void refresh().catch(() => {});
    }, 60000);
    return () => clearInterval(timer);
  }, [auth?.user, refresh]);
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 6000);
    return () => clearTimeout(timer);
  }, [toast]);
  async function mutate(path: string, body: unknown, message: string) {
    if (busyRef.current) return false;
    busyRef.current = true;
    setBusy(true);
    try {
      await api(path, body);
      await refresh();
      setToast({ text: message, error: false });
      return true;
    } catch (error) {
      setToast({ text: (error as Error).message, error: true });
      return false;
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }

  return {
    auth,
    setAuth,
    data,
    setData,
    loadError,
    toast,
    setToast,
    busy,
    busyRef,
    refresh,
    load,
    mutate,
  };
}
