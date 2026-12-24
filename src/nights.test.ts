import { describe, it, expect } from "vitest";
import {
  advanceTime,
  moveTo,
  chooseEncounterOption,
  respondToPager,
  startNight,
  delegatePager,
  adjustedDelegationDuration,
  markTaskForHandover,
  escalateTask,
  spawnTask,
  orderedEncounterChoices,
  initialGameState,
} from "./game";
import { encounters } from "./content";
import { changes, earnedBadges } from "./feedback";

describe("A connected night", () => {
  for (const site of ["bridge", "quay", "hill"] as const) {
    for (const good of [true, false]) {
      it(
        site +
          " follows the " +
          (good ? "stable" : "rescue") +
          " path through to midnight",
        () => {
          const first = startNight(123, site);
          const s = {
            ...first,
            activeTasks: first.activeTasks.slice(0, 1),
            activePagerIds: [],
            nextTaskSpawnAt: 999,
          };
          const attending = respondToPager(s, s.activeTasks[0].id);
          const step = chooseEncounterOption(
            attending,
            good ? "best" : "unsafe",
          );
          expect(step.activeEncounterStepId).toBe(good ? "review" : "rescue");
          const done = chooseEncounterOption(step, good ? "best" : "unsafe");
          const delay = good ? 30 : 12;
          expect(done.followUp?.due).toBe(done.minute + delay);
          const waiting = advanceTime(done, delay - 1);
          expect(waiting.activeTasks).toHaveLength(0);
          const callback = advanceTime(waiting, 1);
          expect(callback.activeTasks[0].trueUrgency).toBe(
            good ? "low" : "critical",
          );
          expect(callback.followUp).toBeUndefined();
          const night = good
            ? chooseEncounterOption(
                respondToPager(callback, callback.activeTasks[0].id),
                "best",
              )
            : callback;
          expect(earnedBadges(night).includes("Full circle")).toBe(good);
          const midnight = spawnTask({ ...night, minute: 190 });
          expect(midnight.activeTasks.at(-1)?.trueUrgency).toBe(
            good ? "low" : "medium",
          );
          expect(
            spawnTask(midnight).activeTasks.filter((t) =>
              t.templateId.startsWith("midnight_"),
            ),
          ).toHaveLength(1);
        },
      );
    }
  }
  it("shows the adjusted team time and reports back once", () => {
    const s = initialGameState();
    const task = s.activeTasks[1];
    const duration = adjustedDelegationDuration(s, task, "fy1");
    const delegated = delegatePager(s, task.id, "fy1");
    expect(delegated.team[0].busyUntil).toBe(duration);
    const returned = advanceTime(delegated, duration);
    expect(returned.teamReturns).toBe(1);
    expect(changes(delegated, returned)).toContain("Priya back · job done");
    expect(advanceTime(returned, 2).teamReturns).toBe(1);
  });
  it("prevents double credit and losing an active patient", () => {
    const s = startNight(12);
    const task = s.activeTasks[0].id;
    const flagged = markTaskForHandover(s, task);
    expect(markTaskForHandover(flagged, task)).toBe(flagged);
    const escalated = escalateTask(flagged, task);
    expect(escalateTask(escalated, task)).toBe(escalated);
    const attending = respondToPager(escalated, task);
    expect(respondToPager(attending, s.activeTasks[1].id)).toBe(attending);
  });
  it("finishes a late case and awards the advertised morning bonus", () => {
    const s = startNight(12);
    const attending = respondToPager(s, s.activeTasks[0].id);
    const late = {
      ...attending,
      minute: 719,
      activeTasks: [],
      activePagerIds: [],
      handoverQuality: 86,
    };
    const step = chooseEncounterOption(late, "best");
    expect(step.minute).toBe(720);
    expect(step.ended).toBe(false);
    const grilling = chooseEncounterOption(step, "best");
    expect(grilling.activeEncounterId).toBe("consultant_grilling");
    const encounter = encounters.find((e) => e.id === "consultant_grilling")!;
    const bonus = orderedEncounterChoices(grilling, encounter).find(
      (c) => c.id === "best",
    )!.consequence.score!;
    const ended = chooseEncounterOption(grilling, "best");
    expect(ended.score - grilling.score).toBe(bonus);
    expect(ended.handoverGrillingDone).toBe(true);
  });
  it("sets the pacing and makes caffeine protect focus", () => {
    const s = startNight(12, "hill", "supported");
    const hard = startNight(12, "hill", "relentless");
    expect(s.nextTaskSpawnAt - hard.nextTaskSpawnAt).toBe(16);
    expect(advanceTime({ ...s, caffeine: 40 }, 5).focus).toBe(s.focus);
    expect(advanceTime(s, 5).focus).toBe(s.focus - 1);
  });
});

it("connects map travel with the actual ward bleep and local attendance cost", () => {
  const start = startNight(4242, "hill");
  const { activeTasks } = start;
  const arrived = moveTo(start, "respiratory");
  expect(arrived.activeEncounterId).toBeUndefined();
  const attending = respondToPager(arrived, activeTasks[0].id);
  expect(attending.activeEncounterId).toBe("night_hill");
  expect(attending.minute - arrived.minute).toBe(1);
  expect(respondToPager(start, activeTasks[0].id).minute).toBe(5);
});

it("scheduled bleeps raise pressure and show the source of the change", () => {
  const state = startNight(42);
  const night = advanceTime(
    { ...state, activeTasks: [], activePagerIds: [] },
    32,
  );
  expect(night.hospitalPressure).toBeGreaterThanOrEqual(
    state.hospitalPressure + 8,
  );
  expect(changes(state, night)).toContain("New bleep · +8 pressure");
});
