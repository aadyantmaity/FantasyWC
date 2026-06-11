import { fetchDraftRoom } from "@/app/actions/leagues";
import { DraftRoom } from "@/components/draft-room";

export default async function DraftPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const data = await fetchDraftRoom(id);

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
    />
  );
}
