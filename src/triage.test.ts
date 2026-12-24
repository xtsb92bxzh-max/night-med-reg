// @vitest-environment jsdom
import { afterEach, describe, it, expect } from "vitest";
import { units, unitCases } from "./clinical";
import { encounters, taskTemplates } from "./content";
import {
  advanceTime,
  attendEmergency,
  chooseEncounterOption,
  currentEncounter,
  deferPager,
  escalateEncounter,
  escalateTask,
  ignorePager,
  initialGameState,
  liveTasks,
  makeTask,
  moveTo,
  orderedEncounterChoices,
  pendingEmergency,
  recallTask,
  respondToPager,
  sendEmergencyTeam,
  startNight,
} from "./game";
import { clearGame, loadGame, saveGame } from "./persistence";
import { referToSurgeons } from "./referral";
import type { GameState } from "./types";
afterEach(clearGame);

const quiet = (): GameState => ({
  ...initialGameState(),
  activePagerIds: [],
  activeTasks: [],
  nextTaskSpawnAt: 999,
});
function withTask(id: string) {
  const s = quiet();
  return {
    ...s,
    activeTasks: [makeTask(taskTemplates.find((t) => t.id === id)!, s)],
  };
}
function roundTrip(state: GameState) {
  saveGame(state);
  return loadGame()!;
}

describe("Promises", () => {
  it.each([15, 30, 60] as const)(
    "returns after %i minutes and only chases once",
    (m) => {
      const id = "p_drug_chart_blue";
      const waiting = roundTrip(deferPager(withTask(id), id, m));
      expect(liveTasks(waiting)).toHaveLength(0);
      expect(waiting.deferredPagerIds).toContain(id);
      expect(waiting.minute).toBe(1);
      const early = advanceTime(waiting, m - 2);
      expect(liveTasks(early)).toHaveLength(0);
      const back = advanceTime(early, 1);
      expect(liveTasks(back)[0]).toMatchObject({
        id,
        promisedAt: m,
        deferred: false,
      });
      expect(back.deferredPagerIds).toHaveLength(0);
      expect(deferPager(back, id)).toBe(back);
      const missed = advanceTime(back, 5);
      expect(missed.reputation).toBe(back.reputation - 3);
      expect(advanceTime(missed, 10).reputation).toBe(missed.reputation);
    },
  );
  it("can bring a job back early and complete it before the promised time", () => {
    const id = "p_drug_chart_blue";
    const back = recallTask(deferPager(withTask(id), id, 30), id);
    const done = chooseEncounterOption(respondToPager(back, id), "best");
    expect(liveTasks(advanceTime(done, 35))).toEqual([]);
  });
  it("leaves the deterioration time intact and forces a response to a crash", () => {
    const id = "p_sepsis";
    const s = withTask(id);
    const due = s.activeTasks[0].dueAt;
    const waiting = deferPager(s, id, 60);
    expect(waiting.activeTasks[0].dueAt).toBe(due);
    const crash = advanceTime(waiting, due - 1);
    expect(pendingEmergency(crash)?.id).toBe(id);
    expect(ignorePager(crash, id)).toBe(crash);
    expect(deferPager(crash, id)).toBe(crash);
    expect(attendEmergency(crash).activeEncounterId).toBe("sepsis_hypotension");
  });
});

describe("Emergency cover", () => {
  it("intervenes at every unit in one seeded shift", () => {
    let s: GameState = {
      ...startNight(19),
      activeTasks: [],
      activePagerIds: [],
      nextTaskSpawnAt: 999,
    };
    const visited = new Set();
    for (let i = 0; i < 3; i++) {
      s = advanceTime(s, s.nextEmergencyAt! - s.minute);
      expect(pendingEmergency(s)).toBeTruthy();
      expect(moveTo(s, "corridor")).toBe(s);
      s = attendEmergency(s);
      visited.add(s.locationId);
      s = chooseEncounterOption(
        chooseEncounterOption(s, "assessment_best"),
        "best",
      );
    }
    expect(visited).toEqual(new Set(units));
    expect(s.emergenciesHandled).toBe(3);
    expect(s.nextEmergencyAt).toBeUndefined();
  });
  it("restores the original ward, question, phone conversation and help after saving mid-emergency", () => {
    let s = respondToPager(withTask("p_sepsis"), "p_sepsis");
    s = chooseEncounterOption(s, "assessment_best");
    s = escalateEncounter(s, "consultant", "review");
    s = referToSurgeons(s);
    const alert = roundTrip(
      advanceTime(
        { ...s, emergencyOrder: ["renal_hdu"], nextEmergencyAt: s.minute + 1 },
        1,
      ),
    );
    expect(pendingEmergency(alert)).toBeTruthy();
    const response = roundTrip(attendEmergency(alert));
    expect(response.locationId).toBe("renal_hdu");
    expect(response.referral).toBeUndefined();
    const back = chooseEncounterOption(
      chooseEncounterOption(response, "assessment_best"),
      "best",
    );
    expect(back).toMatchObject({
      locationId: s.locationId,
      activeEncounterId: s.activeEncounterId,
      activeEncounterStepId: "management",
      referral: s.referral,
      caseSupport: { status: "arrived" },
    });
    expect(orderedEncounterChoices(back, currentEncounter(back)!)).toEqual(
      orderedEncounterChoices(s, currentEncounter(s)!),
    );
    expect(back.attendedTask?.id).toBe("p_sepsis");
    expect(back.resolvedPagerIds).not.toContain("p_sepsis");
    expect(back.resolvedPagerIds).toContain(response.attendedTask!.id);
  });
  it("dispatching cover keeps the current case open and consumes cover", () => {
    const s = advanceTime(
      {
        ...moveTo(quiet(), "ccu"),
        emergencyOrder: ["hdu", "renal_hdu"],
        nextEmergencyAt: 6,
      },
      1,
    );
    const stayed = sendEmergencyTeam(s);
    expect(stayed.activeEncounterId).toBe(s.activeEncounterId);
    expect(pendingEmergency(stayed)).toBeUndefined();
    const again = advanceTime(
      { ...stayed, nextEmergencyAt: stayed.minute + 1 },
      1,
    );
    expect(pendingEmergency(again)).toBeTruthy();
    expect(sendEmergencyTeam(again)).toBe(again);
  });
});

describe("Escalation", () => {
  it("declines the wrong service, gives advice and sends help with a real arrival time", () => {
    const id = "p_sepsis",
      start = withTask(id);
    const refused = escalateTask(start, id, "site", "review");
    expect(refused.activeTasks[0].support?.status).toBe("declined");
    const advice = escalateTask(refused, id, "consultant", "advice");
    expect(advice.activeTasks[0].intelLevel).toBe(2);
    const agreed = escalateTask(advice, id, "ICU", "review");
    const before = advanceTime(agreed, 3);
    expect(before.activeTasks[0].support?.status).toBe("coming");
    const here = advanceTime(before, 1);
    expect(here.activeTasks[0].support?.status).toBe("arrived");
    expect(here.activeTasks[0].dueAt).toBe(start.activeTasks[0].dueAt + 10);
    expect(respondToPager(here, id).caseSupport?.status).toBe("arrived");
  });
  it("closes the job only on accepted takeover, on the phone and during review", () => {
    const id = "p_sepsis";
    const state = withTask(id);
    const refused = escalateTask(state, id, "consultant", "takeover");
    expect(refused.activeTasks).toHaveLength(1);
    const handed = escalateTask(refused, id, "ICU", "takeover");
    expect(handed.activeTasks).toHaveLength(0);
    expect(handed.resolvedPagerIds).toContain(id);
    const bedside = escalateEncounter(
      respondToPager(state, id),
      "ICU",
      "takeover",
    );
    expect(currentEncounter(bedside)).toBeUndefined();
    expect(bedside.resolvedPagerIds).toContain(id);
  });
});

describe("One best answer", () => {
  it.each(units)("has three distinct two-stage cases in %s", (unit) => {
    const cases = unitCases.filter((c) => c.task.locationId === unit);
    expect(cases).toHaveLength(3);
    for (const c of cases) expect(c.encounter.steps).toHaveLength(2);
  });
  it.each(encounters.filter((e) => e.prompt).map((e) => [e.id, e] as const))(
    "%s has a unique key and five distinct options per question",
    (_, e) => {
      for (const step of e.steps ?? [e]) {
        expect(step.prompt).toBeTruthy();
        const choices = orderedEncounterChoices(
          { ...quiet(), activeEncounterStepId: step.id },
          e,
        );
        expect(new Set(choices.map((c) => c.label)).size).toBe(5);
        expect(choices.filter((c) => !c.unsafe)).toHaveLength(1);
        expect(choices.every((c) => c.feedback.length > 45)).toBe(true);
      }
    },
  );
});

it("keeps advice relevant to the current stage and clears it for the next question", () => {
  const start = moveTo(quiet(), "ccu");
  const first = escalateEncounter(start, "specialty", "advice");
  expect(first.caseSupport?.reply).toContain("wedge trace");
  const review = chooseEncounterOption(first, "assessment_best");
  expect(review.caseSupport).toBeUndefined();
  expect(
    escalateEncounter(review, "specialty", "advice").caseSupport?.reply,
  ).toContain("veins");
});

it("initialises the extra wards in a pre-upgrade save without losing the live case", () => {
  const s = respondToPager(withTask("p_sepsis"), "p_sepsis");
  for (const ward of units) {
    Reflect.deleteProperty(s.wardAcuity, ward);
    Reflect.deleteProperty(s.wardMomentum, ward);
    Reflect.deleteProperty(s.locationLastVisited, ward);
  }
  const restored = roundTrip(s);
  expect(restored.activeEncounterId).toBe(s.activeEncounterId);
  expect(restored.minute).toBe(s.minute);
  expect(restored.emergencyOrder).toHaveLength(3);
  expect(restored.wardAcuity.renal_hdu.level).toBeGreaterThan(0);
  expect(advanceTime(restored, 1).minute).toBe(s.minute + 1);
});
