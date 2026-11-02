import { useEffect, useState } from "react";
import { api } from "../api.ts";
import type { MonitorState } from "./monitor-contracts.ts";
export function ResearchNoticeBadge() {
  const [count, setCount] = useState(0);
  useEffect(() => {
    let active = true;
    const load = () =>
      void api<MonitorState>("/research/monitor")
        .then((s) => {
          if (active) setCount(s.notifications.filter((n) => !n.readAt).length);
        })
        .catch(() => {});
    load();
    const timer = setInterval(load, 60000);
    window.addEventListener("research-notifications-changed", load);
    return () => {
      active = false;
      clearInterval(timer);
      window.removeEventListener("research-notifications-changed", load);
    };
  }, []);
  return count ? <b aria-label={`${count}条未读研究通知`}>{count}</b> : null;
}
