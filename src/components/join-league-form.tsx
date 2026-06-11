"use client";

import { useActionState } from "react";
import { joinLeague } from "@/app/actions/leagues";

export function JoinLeagueForm() {
  const [state, action, pending] = useActionState(
    async (_prev: { error?: string; success?: boolean } | null, formData: FormData) => {
      return joinLeague(formData);
    },
    null
  );

  return (
    <form action={action} className="glass rounded-2xl p-6">
      <h2 className="mb-4 text-lg font-semibold">Join League</h2>
      <div className="space-y-3">
        <input
          name="inviteCode"
          placeholder="Invite code"
          required
          className="w-full rounded-lg border border-white/10 bg-white/5 px-4 py-2 text-sm outline-none focus:border-wc-green"
        />
        <button
          type="submit"
          disabled={pending}
          className="w-full rounded-lg border border-white/20 py-2 text-sm font-semibold hover:bg-white/10 disabled:opacity-50"
        >
          {pending ? "Joining…" : "Join League"}
        </button>
        {state?.error && <p className="text-sm text-red-400">{state.error}</p>}
        {state?.success && <p className="text-sm text-emerald-400">Joined successfully!</p>}
      </div>
    </form>
  );
}
