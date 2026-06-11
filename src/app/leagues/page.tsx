import Link from "next/link";
import { getLeagues } from "@/app/actions/leagues";
import { CreateLeagueForm } from "@/components/create-league-form";
import { JoinLeagueForm } from "@/components/join-league-form";

export default async function LeaguesPage() {
  const leagues = await getLeagues();

  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <h1 className="mb-2 text-3xl font-bold">Your Leagues</h1>
      <p className="mb-8 text-zinc-400">
        Create or join a private league (5–8 managers). Your email identifies you across sessions.
      </p>

      <div className="mb-10 grid gap-6 lg:grid-cols-2">
        <CreateLeagueForm />
        <JoinLeagueForm />
      </div>

      {leagues.length === 0 ? (
        <div className="glass rounded-2xl p-8 text-center text-zinc-400">
          No leagues yet. Create one or join with an invite code.
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {leagues.map((league) => (
            <Link
              key={league.id}
              href={`/leagues/${league.id}`}
              className="glass group rounded-2xl p-5 transition hover:border-wc-green/30"
            >
              <div className="mb-2 flex items-start justify-between">
                <h2 className="text-lg font-semibold group-hover:text-wc-green">{league.name}</h2>
                <span
                  className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                    league.draftStatus === "complete"
                      ? "bg-emerald-500/20 text-emerald-400"
                      : league.draftStatus === "live"
                        ? "bg-amber-500/20 text-amber-400"
                        : "bg-zinc-500/20 text-zinc-400"
                  }`}
                >
                  {league.draftStatus}
                </span>
              </div>
              <p className="text-sm text-zinc-400">
                {league.memberCount} managers · Start GW{league.startGameweek}
              </p>
              <p className="mt-2 font-mono text-xs text-zinc-500">
                Invite: {league.inviteCode}
              </p>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
