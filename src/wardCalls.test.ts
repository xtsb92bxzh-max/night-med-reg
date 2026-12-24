import { describe, expect, it } from "vitest";
import { taskTemplates } from "./content";
import {
  chooseEncounterOption,
  currentEncounter,
  initialGameState,
  makeTask,
  moveTo,
  orderedEncounterChoices,
  respondToPager,
  startNight,
  markEncounterForHandover,
  escalateEncounter,
} from "./game";
import { objection, playReferral, referToSurgeons } from "./referral";
import { midnightCall, opening, sites, type Site } from "./nights";
import type { TaskTemplate } from "./types";

function attend(template: TaskTemplate) {
  const initial = initialGameState(22);
  const task = makeTask(template, initial);
  return respondToPager(
    {
      ...initial,
      activeTasks: [task],
      activePagerIds: [task.id],
      nextTaskSpawnAt: 999,
    },
    task.id,
  );
}

describe("Bleep continuity", () => {
  const extra = (Object.keys(sites) as Site[]).flatMap((site) => [
    opening(site),
    opening(site, "stable"),
    opening(site, "urgent"),
    midnightCall(site, true),
    midnightCall(site, false),
  ]);
  it("every template and follow-up opens a playable case at the right ward", () => {
    for (const t of [...taskTemplates, ...extra]) {
      const s = attend(t);
      const e = currentEncounter(s)!;
      expect(e, t.id).toBeDefined();
      expect(e.locationId, t.id).toBe(t.locationId);
      expect(s.locationId).toBe(t.locationId);
      expect(s.completedEncounterIds).not.toContain(e.id);
      expect(s.resolvedPagerIds).not.toContain(t.id);
      expect(orderedEncounterChoices(s, e).length, t.id).toBeGreaterThanOrEqual(
        2,
      );
      if (!t.encounterId) {
        for (const choice of e.choices) {
          const result = chooseEncounterOption(s, choice.id);
          expect(result.activeEncounterId, t.id).toBeUndefined();
          expect(result.locationId).toBe(t.locationId);
          expect(result.resolvedPagerIds).toContain(t.id);
          expect(result.log[0].text).toBe(choice.feedback);
        }
      }
    }
  });
  it("keeps shared encounters on the calling ward through escalation, marking and resolution", () => {
    const t = taskTemplates.find((t) => t.id === "t_anticoag")!;
    let s = attend(t);
    expect(s.locationId).toBe("cardiology");
    s = markEncounterForHandover(s);
    expect(s.handoverMemory.markedTasks.join()).toMatch(/cardiology/i);
    s = escalateEncounter(s);
    expect(s.escalations.at(-1)?.locationId).toBe("cardiology");
    for (let n = 0; n < 5 && s.activeEncounterId; n++) {
      const choice = orderedEncounterChoices(s, currentEncounter(s)!).find(
        (c) => c.id.includes("best"),
      )!;
      s = chooseEncounterOption(s, choice.id);
    }
    expect(s.activeEncounterId).toBeUndefined();
    expect(s.locationId).toBe(t.locationId);
    expect(s.locationLastVisited[t.locationId]).toBe(s.minute);
  });
});
describe("Referral tennis", () => {
  function start() {
    const state = startNight(1, "quay");
    return referToSurgeons(respondToPager(state, state.activeTasks[0].id));
  }
  it("declines even a perforation and allows a review but no transfer", () => {
    let s = start();
    const before = s;
    expect(s.referral?.line).toContain("perforated appendix");
    expect(chooseEncounterOption(s, "best")).toBe(s);
    expect(moveTo(s, "corridor")).toBe(s);
    s = playReferral(s, objection(s).index);
    s = JSON.parse(JSON.stringify(s));
    s = playReferral(s, objection(s).index);
    expect(s.minute).toBe(before.minute + 2);
    expect(s.referral?.outcome).toBe("review");
    expect(s.locationId).toBe("surgical");
    expect(s.activeEncounterId).toBe("night_quay");
    expect(s.log[0].text).toMatch(/declined/);
    expect(referToSurgeons(s)).toBe(s);
    expect(playReferral(s, 1)).toBe(s);
    s = chooseEncounterOption(s, "best");
    expect(s.activeEncounterStepId).toBe("review");
    expect(chooseEncounterOption(s, "best").referral).toBeUndefined();
  });
  it("supports hanging up and losing the call without losing the patient", () => {
    let s = start();
    expect(playReferral(s, -1).referral?.outcome).toBe("withdrawn");
    for (let n = 0; n < 3; n++)
      s = playReferral(s, (objection(s).index + 1) % 3);
    expect(s.referral?.outcome).toBe("cutOff");
    expect(chooseEncounterOption(s, "best").activeEncounterStepId).toBe(
      "review",
    );
  });
});
