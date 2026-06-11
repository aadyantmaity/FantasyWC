import { fetchScoreboard, hasLiveMatches } from "../adapter/espn";
import { createServiceClient } from "../supabase/service";
import { computePlayerFantasyPoints, computeTeamFantasyPoints } from "../scoring/rescore";
import type { Position } from "../types";

export async function pollAndRescore(): Promise<{ polled: number; live: boolean }> {
  const supabase = createServiceClient();
  const matches = await fetchScoreboard();
  const live = hasLiveMatches(matches);

  for (const match of matches) {
    if (match.status === "scheduled") continue;

    const { data: dbMatch } = await supabase
      .from("matches")
      .select("id, gameweek, kickoff_utc")
      .eq("espn_event_id", match.espnEventId)
      .maybeSingle();

    if (!dbMatch) continue;

    await supabase
      .from("matches")
      .update({
        status: match.status,
        home_score: match.homeTeam.score,
        away_score: match.awayTeam.score,
      })
      .eq("id", dbMatch.id);

    for (const ps of match.playerStats) {
      const { data: player } = await supabase
        .from("players")
        .select("id, nation_id, position")
        .eq("espn_player_id", ps.espnPlayerId)
        .maybeSingle();

      if (!player) continue;

      const points = computePlayerFantasyPoints(
        {
          minutes: ps.minutes,
          goals: ps.goals,
          assists: ps.assists,
          clean_sheet: ps.cleanSheet,
          saves: ps.saves,
          pens_saved: ps.pensSaved,
          pens_missed: ps.pensMissed,
          tackles: ps.tackles,
          interceptions: ps.interceptions,
          yellows: ps.yellows,
          reds: ps.reds,
        },
        player.position as Position,
        player.id,
        player.nation_id,
        {
          nationEliminated: new Set(),
          matchKickoff: new Date(dbMatch.kickoff_utc),
        }
      );

      await supabase.from("player_match_stats").upsert(
        {
          match_id: dbMatch.id,
          player_id: player.id,
          minutes: ps.minutes,
          goals: ps.goals,
          assists: ps.assists,
          clean_sheet: ps.cleanSheet,
          saves: ps.saves,
          pens_saved: ps.pensSaved,
          pens_missed: ps.pensMissed,
          tackles: ps.tackles,
          interceptions: ps.interceptions,
          yellows: ps.yellows,
          reds: ps.reds,
          fantasy_points: points,
          corrected_at: new Date().toISOString(),
        },
        { onConflict: "match_id,player_id" }
      );
    }

    for (const ts of match.teamStats) {
      const { data: nation } = await supabase
        .from("nations")
        .select("id")
        .eq("espn_team_id", ts.espnTeamId)
        .maybeSingle();

      if (!nation) continue;

      const points = computeTeamFantasyPoints(
        {
          possession: ts.possession,
          goals_for: ts.goalsFor,
          goals_against: ts.goalsAgainst,
          clean_sheet: ts.cleanSheet,
          own_goals: ts.ownGoals,
          result: ts.result,
          advanced: ts.advanced,
        },
        nation.id,
        {
          nationEliminated: new Set(),
          matchKickoff: new Date(dbMatch.kickoff_utc),
        }
      );

      await supabase.from("team_match_stats").upsert(
        {
          match_id: dbMatch.id,
          nation_id: nation.id,
          possession: ts.possession,
          goals_for: ts.goalsFor,
          goals_against: ts.goalsAgainst,
          clean_sheet: ts.cleanSheet,
          own_goals: ts.ownGoals,
          result: ts.result,
          advanced: ts.advanced,
          fantasy_points: points,
          corrected_at: new Date().toISOString(),
        },
        { onConflict: "match_id,nation_id" }
      );
    }
  }

  return { polled: matches.length, live };
}
