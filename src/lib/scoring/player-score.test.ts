import { describe, expect, it } from "vitest";
import { playerScore } from "./player-score";
import type { PlayerMatchStatsInput } from "../types";

const base: PlayerMatchStatsInput = {
  minutes: 90,
  goals: 0,
  assists: 0,
  cleanSheet: false,
  saves: 0,
  pensSaved: 0,
  pensMissed: 0,
  tackles: 0,
  interceptions: 0,
  yellows: 0,
  reds: 0,
};

describe("playerScore", () => {
  it("returns 0 for 0 minutes", () => {
    expect(playerScore({ ...base, minutes: 0 }, "FWD")).toBe(0);
  });

  it("awards appearance points", () => {
    expect(playerScore({ ...base, minutes: 45 }, "MID")).toBe(1);
    expect(playerScore({ ...base, minutes: 90 }, "MID")).toBe(2);
  });

  it("scores goals by position", () => {
    expect(playerScore({ ...base, goals: 1 }, "FWD")).toBe(6);
    expect(playerScore({ ...base, goals: 1 }, "MID")).toBe(7);
    expect(playerScore({ ...base, goals: 1 }, "DEF")).toBe(8);
  });

  it("awards clean sheet to GK and DEF only", () => {
    expect(playerScore({ ...base, cleanSheet: true }, "DEF")).toBe(12);
    expect(playerScore({ ...base, cleanSheet: true }, "MID")).toBe(2);
    expect(playerScore({ ...base, cleanSheet: true, minutes: 30 }, "DEF")).toBe(1);
  });

  it("handles GK saves and penalty saves", () => {
    expect(
      playerScore({ ...base, saves: 6, pensSaved: 1 }, "GK")
    ).toBe(9);
  });

  it("doubles captain points", () => {
    expect(
      playerScore({ ...base, goals: 1, assists: 1 }, "FWD", { isCaptain: true })
    ).toBe(18);
  });
});
