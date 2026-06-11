import Link from "next/link";
import { fetchDraftRoom } from "@/app/actions/leagues";
import { DraftRoom } from "@/components/draft-room";

export default async function DraftPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const data = await fetchDraftRoom(id);

  if (!data.readiness.canEnterDraftRoom) {
    return (
      <div className="mx-auto flex min-h-[60vh] max-w-lg flex-col items-center justify-center px-4 text-center">
        <h1 className="mb-2 text-2xl font-bold">Draft room not open yet</h1>
        <p className="mb-6 text-zinc-400">
          This league needs at least {data.minLeagueMembers} managers before the draft room
          opens. Currently {data.readiness.memberCount} of {data.minLeagueMembers} have joined.
        </p>
        <Link
          href={`/leagues/${id}`}
          className="rounded-lg border border-white/20 px-4 py-2 text-sm hover:bg-white/10"
        >
          ← Back to league
        </Link>
      </div>
    );
  }

  return (
    <DraftRoom
      leagueId={id}
      leagueName={data.leagueName}
      initialPicks={data.picks}
      initialAvailable={data.available}
      initialClock={data.clock}
      members={data.members}
      rosters={data.rosters}
      myMemberId={data.myMemberId}
      isCommissioner={data.isCommissioner}
      draftStatus={data.draftStatus}
      initialPresence={data.presence}
      initialReadiness={data.readiness}
    />
  );
}
