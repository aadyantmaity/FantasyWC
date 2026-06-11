"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { resetLeagueAction, restartLeagueDraft } from "@/app/actions/leagues";

interface CommissionerPanelProps {
  leagueId: string;
  draftStatus: "pending" | "live" | "complete";
  isCommissioner: boolean;
  memberCount: number;
  minMembers: number;
}

export function CommissionerPanel({
  leagueId,
  draftStatus,
  isCommissioner,
  memberCount,
  minMembers,
}: CommissionerPanelProps) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  if (!isCommissioner) return null;

  function run(action: () => Promise<{ error?: string; success?: boolean }>, confirmMsg?: string) {
    if (confirmMsg && !window.confirm(confirmMsg)) return;
    setError(null);
    setMessage(null);
    startTransition(async () => {
      const result = await action();
      if (result.error) setError(result.error);
      else {
        setMessage("Done");
        router.refresh();
      }
    });
  }

  return (
    <div className="mt-6 rounded-xl border border-amber-500/30 bg-amber-500/5 p-4">
      <h3 className="mb-2 text-sm font-semibold text-amber-300">Commissioner Controls</h3>
      {draftStatus === "pending" && memberCount < minMembers && (
        <p className="mb-2 text-xs text-zinc-500">
          Draft opens at {minMembers} managers ({memberCount}/{minMembers}). Start the draft from
          the draft room once everyone is present.
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        {draftStatus === "pending" && memberCount >= minMembers && (
          <a
            href={`/leagues/${leagueId}/draft`}
            className="rounded-lg bg-wc-green px-4 py-2 text-sm font-semibold text-black"
          >
            Open Draft Room
          </a>
        )}
        {(draftStatus === "live" || draftStatus === "complete") && (
          <button
            type="button"
            disabled={pending}
            onClick={() =>
              run(
                () => restartLeagueDraft(leagueId),
                "Restart the draft? All picks and rosters will be cleared."
              )
            }
            className="rounded-lg border border-white/20 px-4 py-2 text-sm font-semibold hover:bg-white/10 disabled:opacity-50"
          >
            Restart Draft
          </button>
        )}
        <button
          type="button"
          disabled={pending}
          onClick={() =>
            run(
              () => resetLeagueAction(leagueId),
              "Reset the entire league? Draft, rosters, matchups, and standings will be wiped."
            )
          }
          className="rounded-lg border border-red-500/40 bg-red-500/10 px-4 py-2 text-sm font-semibold text-red-300 hover:bg-red-500/20 disabled:opacity-50"
        >
          Reset League
        </button>
      </div>
      {error && <p className="mt-2 text-sm text-red-400">{error}</p>}
      {message && <p className="mt-2 text-sm text-emerald-400">{message}</p>}
    </div>
  );
}
