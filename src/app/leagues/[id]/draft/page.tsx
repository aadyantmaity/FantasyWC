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
      initialPicks={data.picks}
      initialAvailable={data.available}
      onClock={data.onClock}
      myMemberId={data.myMemberId}
    />
  );
}
