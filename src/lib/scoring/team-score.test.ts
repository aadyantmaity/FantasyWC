import { describe, expect, it } from "vitest";
import { teamScore } from "./team-score";

describe("teamScore", () => {
  it("scores possession above/below 50%", () => {
    expect(teamScore({
      possession: 70,
      goalsFor: 0,
      goalsAgainst: 0,
      cleanSheet: false,
      ownGoals: 0,
      result: "D",
      advanced: false,
    })).toBe(3);

    expect(teamScore({
      possession: 40,
      goalsFor: 0,
      goalsAgainst: 0,
      cleanSheet: false,
      ownGoals: 0,
      result: "D",
      advanced: false,
    })).toBe(0);
  });

  it("scores win, clean sheet, and advancement", () => {
    expect(teamScore({
      possession: 55,
      goalsFor: 2,
      goalsAgainst: 0,
      cleanSheet: true,
      ownGoals: 0,
      result: "W",
      advanced: true,
    })).toBe(14);
  });

  it("penalizes goals conceded and own goals", () => {
    expect(teamScore({
      possession: 50,
      goalsFor: 0,
      goalsAgainst: 4,
      cleanSheet: false,
      ownGoals: 1,
      result: "L",
      advanced: false,
    })).toBe(-4);
  });
});
