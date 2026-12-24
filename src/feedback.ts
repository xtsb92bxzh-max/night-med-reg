import { handoverMemoryScore, liveTasks, visibleRisk } from "./game";
import { colleagues } from "./nights";
import type { GameState } from "./types";

const stats = {
  patientSafety: "Safety",
  hospitalPressure: "Pressure",
  oversight: "Oversight",
  stamina: "Stamina",
  focus: "Focus",
  reputation: "Reputation",
  clinicalConfidence: "Confidence",
  caffeine: "Caffeine",
  handoverQuality: "Handover",
  score: "Score",
  datix: "Datix",
  dangerousDelays: "Delays",
  patientsStabilised: "Stabilised",
  regSense: "Reg sense",
  pagerBacklog: "Backlog",
  emergenciesHandled: "Emergencies",
  inappropriateAvoided: "Avoided",
  breaksTaken: "Breaks",
  chaosSurvived: "Chaos",
  consultantEscalations: "Consultant calls",
};
export function changes(before: GameState, after: GameState) {
  const result: string[] = [];
  for (const name of earnedBadges(after))
    if (!earnedBadges(before).includes(name)) result.push("★ " + name);
  for (const member of before.team)
    if (
      member.assignment &&
      after.team.find((t) => t.id === member.id)?.busyUntil === 0
    )
      result.push(
        colleagues[member.id].name +
          " back · " +
          (member.assignment.success ? "job done" : "needs support"),
      );
  if (after.nextTaskSpawnAt !== before.nextTaskSpawnAt)
    result.push("New bleep · +8 pressure");
  if (before.followUp && !after.followUp) result.push("Ward called back");
  if ((after.interrupted?.length ?? 0) < (before.interrupted?.length ?? 0))
    result.push("Previous case resumed");
  for (const task of after.activeTasks) {
    const previous = before.activeTasks.find((t) => t.id === task.id);
    if (!previous) continue;
    if (task.overdue && !previous.overdue)
      result.push("Missed review · " + task.sender);
    else if (
      previous.reviewAt != null &&
      task.reviewAt == null &&
      after.minute >= previous.reviewAt
    )
      result.push("Review due · " + task.sender);
    if (
      previous.support?.status === "coming" &&
      task.support?.status === "arrived"
    )
      result.push("Help arrived · " + task.sender);
  }

  function delta(name: string, value: number) {
    if (value)
      result.push(name + " " + (value > 0 ? "+" : "−") + Math.abs(value));
  }
  if (after.minute !== before.minute)
    result.push(after.minute - before.minute + "m elapsed");
  for (const key of Object.keys(stats) as (keyof typeof stats)[])
    delta(stats[key], after[key] - before[key]);
  for (const member of after.team) {
    const prior = before.team.find((t) => t.id === member.id)!;
    delta(colleagues[member.id].name + " trust", member.trust - prior.trust);
    if (member.assignment && !prior.assignment)
      delta(
        colleagues[member.id].name + " fatigue",
        member.fatigue - prior.fatigue,
      );
  }
  for (const resource of after.resources)
    delta(
      resource.label,
      resource.charges -
        (before.resources.find((r) => r.id === resource.id)?.charges ?? 0),
    );
  for (const task of after.activeTasks) {
    const original = before.activeTasks.find((t) => t.id === task.id);
    if (original) delta("Deadline (min)", task.dueAt - original.dueAt);
  }
  if (before.birdStatus !== after.birdStatus)
    result.push("Bird " + after.birdStatus);
  return result;
}

export function guidance(s: GameState) {
  if (s.referral && !s.referral.outcome)
    return "The ward is waiting. You can hang up at any time.";
  if (s.activeEncounterId === "consultant_grilling")
    return (
      "Handover memory " +
      handoverMemoryScore(s) +
      "/100 · 65 unlocks the structured handover bonus."
    );
  if (s.stamina < 18 || s.focus < 18)
    return "Running on fumes. Use a snack or take a break in the mess.";
  const next = liveTasks(s, "deadline").find(
    (t) =>
      t.source !== "treat" &&
      !t.penaltyApplied &&
      !["low", "nonsense"].includes(visibleRisk(t)),
  );
  if (next && next.dueAt - s.minute <= 12)
    return (
      "Time check · " +
      Math.max(0, next.dueAt - s.minute) +
      "m left · " +
      next.message
    );
  if (s.activeEncounterId)
    return "Finish this review before attending another. Other deadlines keep running.";
  if (s.hospitalPressure > 70 || s.oversight < 35)
    return "Bleeps arrive faster now. Visit a ? ward to restore oversight and reduce pressure.";
  if (s.followUp)
    return (
      "Ward update in " +
      (s.followUp.due - s.minute) +
      "m. Keep some time free."
    );
  if (next?.intelLevel === 0)
    return "Risk unknown. Clarify before committing the team.";
  if (!next)
    return "Check the ? wards or recover in the mess before the next call.";
  return "Reach 09:00 safely. Attend to take charge, or delegate a suitable job.";
}

export const badges = [
  {
    label: "Full circle",
    goal: "Close a hospital callback",
    earned: (s: GameState) => !!s.closedLoop,
  },
  {
    label: "Night crew",
    goal: "Get three successful reports back",
    earned: (s: GameState) => (s.teamReturns ?? 0) >= 3,
  },
  {
    label: "Frequent flyer",
    goal: "Contain the bird",
    earned: (s: GameState) => s.birdStatus === "contained",
  },
  {
    label: "Paper trail",
    goal: "Finish handover with memory of 65 or more",
    earned: (s: GameState) =>
      s.handoverGrillingDone && handoverMemoryScore(s) >= 65,
  },
  {
    label: "Uneventful, apparently",
    goal: "Finish handover without a Datix",
    earned: (s: GameState) => s.handoverGrillingDone && s.datix === 0,
  },
];
const key = "night-med-reg:badges";
export function earnedBadges(s: GameState) {
  return badges.filter((b) => b.earned(s)).map((b) => b.label);
}
export function collection() {
  try {
    const list = JSON.parse(localStorage.getItem(key) ?? "[]");
    return Array.isArray(list) ? (list as string[]) : [];
  } catch {
    return [];
  }
}
export function collect(s: GameState) {
  try {
    localStorage.setItem(
      key,
      JSON.stringify([...new Set([...collection(), ...earnedBadges(s)])]),
    );
  } catch {
    /* Storage is optional. */
  }
}
