"use client";

import { useActionState } from "react";
import { createLeague } from "@/app/actions/leagues";

export function CreateLeagueForm() {
  const [state, action, pending] = useActionState(
    async (_prev: { error?: string; success?: boolean } | null, formData: FormData) => {
      return createLeague(formData);
    },
    null
  );

  return (
    <form action={action} className="glass rounded-2xl p-6">
      <h2 className="mb-4 text-lg font-semibold">Create League</h2>
      <div className="space-y-3">
        <input
          name="name"
          placeholder="League name"
          required
          className="w-full rounded-lg border border-white/10 bg-white/5 px-4 py-2 text-sm outline-none focus:border-wc-green"
        />
        <input
          name="teamName"
          placeholder="Your team name"
          required
          className="w-full rounded-lg border border-white/10 bg-white/5 px-4 py-2 text-sm outline-none focus:border-wc-green"
        />
        <button
          type="submit"
          disabled={pending}
          className="w-full rounded-lg bg-wc-green py-2 text-sm font-semibold text-black disabled:opacity-50"
        >
          {pending ? "Creating…" : "Create League"}
        </button>
        {state?.error && <p className="text-sm text-red-400">{state.error}</p>}
        {state?.success && <p className="text-sm text-emerald-400">League created!</p>}
      </div>
    </form>
  );
}
