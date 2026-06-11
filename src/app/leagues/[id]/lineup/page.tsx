import { fetchRoster } from "@/app/actions/leagues";
import { LineupPageClient } from "@/components/lineup-editor";

export default async function LineupPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const { roster, lineup } = await fetchRoster(id, 1);

  return (
    <LineupPageClient
      params={params}
      gameweek={1}
      roster={roster}
      lineup={lineup}
    />
  );
}
