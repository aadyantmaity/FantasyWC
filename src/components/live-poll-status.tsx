"use client";

import { useEffect, useState } from "react";

interface PollStatus {
  ok: boolean;
  polled?: number;
  live?: boolean;
  polledAt?: string;
  error?: string;
}

export function useLivePoll(intervalMs = 60_000) {
  const [status, setStatus] = useState<PollStatus | null>(null);

  useEffect(() => {
    async function poll() {
      try {
        const res = await fetch("/api/scoreboard");
        const data = await res.json();
        setStatus({
          ok: res.ok,
          polled: data.count,
          live: data.matches?.some?.(
            (m: { status: string }) => m.status === "live"
          ),
          polledAt: new Date().toISOString(),
        });
      } catch {
        setStatus({ ok: false, error: "Poll failed" });
      }
    }

    poll();
    const id = setInterval(poll, intervalMs);
    return () => clearInterval(id);
  }, [intervalMs]);

  return status;
}

export function LivePollStatus() {
  const status = useLivePoll();

  if (!status) return null;

  return (
    <span className="text-xs text-zinc-500">
      {status.live ? (
        <span className="text-emerald-400">● Live</span>
      ) : (
        <span>Updated {status.polledAt ? new Date(status.polledAt).toLocaleTimeString() : "—"}</span>
      )}
    </span>
  );
}
