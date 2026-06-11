import { fetchScoreboard } from "@/lib/adapter/espn";
import { getDb } from "@/lib/db/client";
import { computePlayerFantasyPoints, computeTeamFantasyPoints } from "@/lib/scoring/rescore";
import type { Position } from "@/lib/types";

export async function pollAndRescore(): Promise<{ polled: number; live: boolean }> {
  const sql = getDb();
  const matches = await fetchScoreboard();
  const live = matches.some((m) => m.status === "live");

  for (const match of matches) {
    if (match.status === "scheduled") continue;

    const dbMatches = await sql<{ id: string; gameweek: number; kickoff_utc: Date }[]>`
      SELECT id, gameweek, kickoff_utc
      FROM matches
      WHERE espn_event_id = ${match.espnEventId}
      LIMIT 1
    `;

    const dbMatch = dbMatches[0];
    if (!dbMatch) continue;

    await sql`
      UPDATE matches
      SET status = ${match.status}, home_score = ${match.homeTeam.score}, away_score = ${match.awayTeam.score}
      WHERE id = ${dbMatch.id}::uuid
    `;

    for (const ps of match.playerStats) {
      const players = await sql<{ id: string; nation_id: string; position: Position }[]>`
        SELECT id, nation_id, position FROM players WHERE espn_player_id = ${ps.espnPlayerId} LIMIT 1
      `;
      const player = players[0];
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
        player.position,
        player.id,
        player.nation_id,
        { nationEliminated: new Set(), matchKickoff: new Date(dbMatch.kickoff_utc) }
      );

      await sql`
        INSERT INTO player_match_stats (
          match_id, player_id, minutes, goals, assists, clean_sheet, saves,
          pens_saved, pens_missed, tackles, interceptions, yellows, reds,
          fantasy_points, corrected_at
        ) VALUES (
          ${dbMatch.id}::uuid, ${player.id}::uuid, ${ps.minutes}, ${ps.goals}, ${ps.assists},
          ${ps.cleanSheet}, ${ps.saves}, ${ps.pensSaved}, ${ps.pensMissed}, ${ps.tackles},
          ${ps.interceptions}, ${ps.yellows}, ${ps.reds}, ${points}, NOW()
        )
        ON CONFLICT (match_id, player_id) DO UPDATE SET
          minutes = EXCLUDED.minutes,
          goals = EXCLUDED.goals,
          assists = EXCLUDED.assists,
          clean_sheet = EXCLUDED.clean_sheet,
          saves = EXCLUDED.saves,
          pens_saved = EXCLUDED.pens_saved,
          pens_missed = EXCLUDED.pens_missed,
          tackles = EXCLUDED.tackles,
          interceptions = EXCLUDED.interceptions,
          yellows = EXCLUDED.yellows,
          reds = EXCLUDED.reds,
          fantasy_points = EXCLUDED.fantasy_points,
          corrected_at = NOW()
      `;
    }

    for (const ts of match.teamStats) {
      const nations = await sql<{ id: string }[]>`
        SELECT id FROM nations WHERE espn_team_id = ${ts.espnTeamId} LIMIT 1
      `;
      const nation = nations[0];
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
        { nationEliminated: new Set(), matchKickoff: new Date(dbMatch.kickoff_utc) }
      );

      await sql`
        INSERT INTO team_match_stats (
          match_id, nation_id, possession, goals_for, goals_against, clean_sheet,
          own_goals, result, advanced, fantasy_points, corrected_at
        ) VALUES (
          ${dbMatch.id}::uuid, ${nation.id}::uuid, ${ts.possession}, ${ts.goalsFor},
          ${ts.goalsAgainst}, ${ts.cleanSheet}, ${ts.ownGoals}, ${ts.result},
          ${ts.advanced}, ${points}, NOW()
        )
        ON CONFLICT (match_id, nation_id) DO UPDATE SET
          possession = EXCLUDED.possession,
          goals_for = EXCLUDED.goals_for,
          goals_against = EXCLUDED.goals_against,
          clean_sheet = EXCLUDED.clean_sheet,
          own_goals = EXCLUDED.own_goals,
          result = EXCLUDED.result,
          advanced = EXCLUDED.advanced,
          fantasy_points = EXCLUDED.fantasy_points,
          corrected_at = NOW()
      `;
    }
  }

  return { polled: matches.length, live };
}
