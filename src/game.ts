import { caseAdvice } from "./advice";
import { wardQuestions } from "./wardQuestions";
import { units, unitCases } from "./clinical";
import { wardCall, bleepText } from "./wardCalls";
import {
  colleagues,
  opening,
  midnightCall,
  pace,
  sites,
  type Site,
  type Difficulty,
} from "./nights";
import {
  encounters,
  locations,
  pagerEvents,
  SHIFT_LENGTH,
  taskTemplates,
} from "./content";
import { treatTemplates } from "./treatPack";
import type {
  ActivePager,
  ActiveTask,
  Consequence,
  Encounter,
  EncounterChoice,
  EscalationTarget,
  RequestKind,
  Support,
  GameState,
  HandoverMemory,
  LocationId,
  ResourceItem,
  ResourceItemId,
  ShiftLogEntry,
  ShiftPhase,
  TaskTemplate,
  TeamMember,
  TeamMemberId,
  WardAcuityState,
  WardMomentumState,
} from "./types";

const clamp = (value: number, min = 0, max = 100) =>
  Math.max(min, Math.min(max, value));

const clinicalLocations = locations
  .filter((l) => !["mess", "lifts", "estates"].includes(l.id))
  .map((location) => location.id);

const uniqueItems = <T>(items: T[]): T[] => [...new Set(items)];

export function formatClock(minute: number): string {
  const start = 21 * 60;
  const total = start + minute;
  const hours = Math.floor(total / 60) % 24;
  const mins = total % 60;
  return `${hours.toString().padStart(2, "0")}:${mins.toString().padStart(2, "0")}`;
}

export function shiftPhaseFor(minute: number): ShiftPhase {
  if (minute >= 600) return "pre_handover";
  if (minute >= 240) return "deep";
  return "early";
}

export function nextRandom(seed: number): [number, number] {
  const nextSeed = (seed * 1664525 + 1013904223) >>> 0;
  return [nextSeed / 4294967296, nextSeed];
}

export function chooseWeighted<T extends { weight: number }>(
  items: T[],
  seed: number,
): [T | undefined, number] {
  if (!items.length) return [undefined, seed];
  const total = items.reduce((sum, item) => sum + Math.max(0, item.weight), 0);
  if (total <= 0) return [items[0], seed];
  const [roll, nextSeed] = nextRandom(seed);
  let cursor = roll * total;
  for (const item of items) {
    cursor -= Math.max(0, item.weight);
    if (cursor <= 0) return [item, nextSeed];
  }
  return [items[items.length - 1], nextSeed];
}

function initialWardAcuity(): Record<LocationId, WardAcuityState> {
  return Object.fromEntries(
    locations.map((location) => [
      location.id,
      {
        level:
          location.risk === "volatile"
            ? 45
            : location.risk === "high"
              ? 35
              : location.risk === "moderate"
                ? 24
                : 12,
        unresolvedRisk: 0,
      },
    ]),
  ) as Record<LocationId, WardAcuityState>;
}

function initialWardMomentum(): Record<LocationId, WardMomentumState> {
  return Object.fromEntries(
    locations.map((location) => [
      location.id,
      {
        tags:
          location.risk === "volatile"
            ? ["fragile"]
            : location.id === "mau"
              ? ["flow"]
              : [],
        pressure:
          location.risk === "volatile"
            ? 34
            : location.risk === "high"
              ? 26
              : location.risk === "moderate"
                ? 18
                : 8,
        lastShiftedAt: 0,
      },
    ]),
  ) as Record<LocationId, WardMomentumState>;
}

function initialHandoverMemory(): HandoverMemory {
  return {
    notableRisks: [],
    unresolvedRisks: [],
    clarifiedRisks: [],
    escalations: [],
    deteriorations: [],
    wardHotSpots: [],
    delegatedJobs: [],
    markedTasks: [],
    resolvedEncounters: [],
  };
}

function initialLocationLastVisited(): Record<LocationId, number> {
  return Object.fromEntries(
    locations.map((location) => [location.id, location.id === "mau" ? 0 : -12]),
  ) as Record<LocationId, number>;
}

function initialTeam(): TeamMember[] {
  return [
    {
      id: "fy1",
      name: "FY1",
      role: "Keen, overloaded, good for contained jobs",
      busyUntil: 0,
      strengths: ["routine jobs", "simple prescribing", "low-risk reviews"],
      trust: 60,
      fatigue: 18,
      recentDelegations: 0,
    },
    {
      id: "trusted_fy2",
      name: "Trusted FY2",
      role: "Solid with sick-ish patients if briefed well",
      busyUntil: 0,
      strengths: ["urgent reviews", "handover jobs", "clear escalation"],
      trust: 68,
      fatigue: 22,
      recentDelegations: 0,
    },
    {
      id: "locum_no_login",
      name: "Locum without login",
      role: "Clinically useful, digitally cursed",
      busyUntil: 0,
      strengths: ["bedside assessment", "practical ward help"],
      trust: 42,
      fatigue: 28,
      recentDelegations: 0,
    },
    {
      id: "bed_manager",
      name: "Bed manager",
      role: "Flow, beds, transport, and applied diplomacy",
      busyUntil: 0,
      strengths: ["flow", "systems", "logistics"],
      trust: 58,
      fatigue: 20,
      recentDelegations: 0,
    },
  ];
}

function initialResources(): ResourceItem[] {
  return [
    {
      id: "coffee",
      label: "Coffee",
      charges: 2,
      description: "+caffeine, +focus, 2m",
      usableWhen: "always",
    },
    {
      id: "snack",
      label: "Snack",
      charges: 1,
      description: "+stamina, +focus, 3m",
      usableWhen: "always",
    },
    {
      id: "guideline_app",
      label: "Guideline app",
      charges: 2,
      description: "Clinical confidence during an encounter",
      usableWhen: "encounter",
    },
    {
      id: "abg_kit",
      label: "ABG kit",
      charges: 1,
      description: "Respiratory/metabolic shortcut",
      usableWhen: "encounter",
    },
    {
      id: "cannula_kit",
      label: "Cannula kit",
      charges: 1,
      description:
        "Use when juggling tasks: +stamina, +patient safety, +reputation, 1m",
      usableWhen: "task",
    },
    {
      id: "consultant_advice",
      label: "Consultant advice token",
      charges: 1,
      description: "A second opinion during a review",
      usableWhen: "encounter",
    },
    {
      id: "radiology_persuasion",
      label: "Radiology persuasion token",
      charges: 1,
      description:
        "Use while tasks are active: +reputation, +patient safety, +score, 2m",
      usableWhen: "task",
    },
  ];
}

export function makeTask(
  template: TaskTemplate,
  state: GameState,
  id = template.id,
): ActiveTask {
  const timeToDeterioration = rebalanceDeterioration(template);
  const intelLevel =
    template.vague || template.regSense || template.category === "ambiguous"
      ? 0
      : template.trueUrgency === "nonsense"
        ? 2
        : 1;
  return {
    id,
    templateId: template.id,
    locationId: template.locationId,
    message: bleepText(template.id, template.message),
    sender: template.sender,
    source: template.source,
    claimedUrgency: template.claimedUrgency,
    trueUrgency: template.trueUrgency,
    category: template.category,
    encounterId: template.encounterId,
    createdAt: state.minute,
    seenAt: state.minute,
    lastUpdatedAt: state.minute,
    dueAt: state.minute + timeToDeterioration,
    status: "new",
    penaltyApplied: false,
    vague: Boolean(template.vague),
    regSense: Boolean(template.regSense),
    deferred: false,
    intelLevel,
    markedForHandover: false,
    ignored: template.ignored,
    handledWell: template.handledWell,
    revealAtIntel1: template.revealAtIntel1,
    revealAtIntel2:
      wardQuestions[template.id]?.[1] ??
      encounters.find((e) => e.id === template.encounterId)?.vignette ??
      template.revealAtIntel2,
    delegableTo: template.delegableTo,
    riskyDelegateTo: template.riskyDelegateTo,
    delegationDuration: template.delegationDuration,
  };
}

function isBirdTask(task: Pick<ActiveTask, "templateId" | "message">): boolean {
  return /\b(bird|pigeon|duck|ducklings)\b/i.test(
    `${task.templateId} ${task.message}`,
  );
}

function isBirdEncounter(encounter: Encounter): boolean {
  return /\b(bird|pigeon|duck|ducklings|winged)\b/i.test(
    `${encounter.id} ${encounter.title} ${encounter.vignette}`,
  );
}

function sightBirdIfNeeded<T extends { birdStatus: GameState["birdStatus"] }>(
  state: T,
): T {
  return state.birdStatus === "unseen"
    ? { ...state, birdStatus: "sighted" }
    : state;
}

function resolveBirdTaskStatus(
  state: GameState,
  task: ActiveTask,
  outcome: "contained" | "loose" | "sighted",
): GameState {
  if (!isBirdTask(task)) return state;
  if (outcome === "contained") return { ...state, birdStatus: "contained" };
  if (outcome === "loose" && state.birdStatus !== "contained")
    return { ...state, birdStatus: "loose" };
  return sightBirdIfNeeded(state);
}

function resolveBirdEncounterStatus(
  state: GameState,
  encounter: Encounter,
  choice: EncounterChoice,
): GameState {
  if (!isBirdEncounter(encounter)) return state;
  if (choice.id === "best" && !choice.unsafe)
    return { ...state, birdStatus: "contained" };
  if (choice.unsafe && state.birdStatus !== "contained")
    return { ...state, birdStatus: "loose" };
  return sightBirdIfNeeded(state);
}

function rebalanceDeterioration(template: TaskTemplate): number {
  const original = template.timeToDeterioration;
  if (template.trueUrgency === "critical") return clamp(original, 10, 25);
  if (template.trueUrgency === "high")
    return clamp(Math.max(original, original + 15), 25, 60);
  if (template.trueUrgency === "medium")
    return clamp(Math.max(original + 35, 60), 60, 120);
  return clamp(Math.max(original + 50, 90), 90, 180);
}

function phaseAllowed(template: TaskTemplate, phase: ShiftPhase): boolean {
  return !template.phases || template.phases.includes(phase);
}

function pickStartingTemplate(
  pool: TaskTemplate[],
  seed: number,
  usedIds: Set<string>,
): [TaskTemplate | undefined, number] {
  return chooseWeighted(
    pool.filter((template) => !usedIds.has(template.id)),
    seed,
  );
}

function startingTasks(state: GameState): [ActiveTask[], number] {
  if (state.rngSeed === 92821) {
    return [
      ["p_sepsis", "p_drug_chart_blue", "t_reg_1"]
        .map((id) => taskTemplates.find((template) => template.id === id))
        .filter(Boolean)
        .map((template) => makeTask(template!, state)),
      state.rngSeed,
    ];
  }
  const phase = shiftPhaseFor(state.minute);
  const earlyTemplates = taskTemplates.filter(
    (template) =>
      !template.id.startsWith("unit_") && phaseAllowed(template, phase),
  );
  const pools = [
    earlyTemplates.filter(
      (template) =>
        ["critical", "high"].includes(template.trueUrgency) &&
        template.source === "pager",
    ),
    earlyTemplates.filter(
      (template) =>
        template.regSense ||
        template.source === "system" ||
        template.category === "ambiguous",
    ),
    earlyTemplates.filter((template) =>
      ["routine", "inappropriate", "absurd"].includes(template.category),
    ),
  ];
  const usedIds = new Set<string>();
  let seed = state.rngSeed;
  const selected = pools.flatMap((pool) => {
    const [template, nextSeed] = pickStartingTemplate(
      pool.length ? pool : earlyTemplates,
      seed,
      usedIds,
    );
    seed = nextSeed;
    if (!template) return [];
    usedIds.add(template.id);
    return [template];
  });
  return [selected.map((template) => makeTask(template, state)), seed];
}

export function randomRunSeed(): number {
  if (globalThis.crypto?.getRandomValues) {
    const values = new Uint32Array(1);
    globalThis.crypto.getRandomValues(values);
    return values[0] || 92821;
  }
  return (Date.now() ^ Math.floor(Math.random() * 4294967295)) >>> 0;
}

export function initialGameState(seed = 92821): GameState {
  const base: GameState = {
    minute: 0,
    locationId: "mau",
    stamina: 82,
    focus: 78,
    reputation: 50,
    patientSafety: 72,
    pagerBacklog: 3,
    clinicalConfidence: 45,
    caffeine: 25,
    score: 0,
    handoverQuality: 35,
    emergenciesHandled: 0,
    patientsStabilised: 0,
    dangerousDelays: 0,
    inappropriateAvoided: 0,
    breaksTaken: 0,
    datix: 0,
    consultantEscalations: 0,
    chaosSurvived: 0,
    birdStatus: "unseen",
    rngSeed: seed,
    shiftPhase: "early",
    activeTasks: [],
    completedTaskIds: [],
    nextTaskSpawnAt: 32,
    wardAcuity: initialWardAcuity(),
    wardMomentum: initialWardMomentum(),
    regSense: 18,
    hospitalPressure: 32,
    oversight: 68,
    locationLastVisited: initialLocationLastVisited(),
    activePagerIds: [],
    resolvedPagerIds: [],
    deferredPagerIds: [],
    completedEncounterIds: [],
    activeEncounterStepId: undefined,
    handoverGrillingDone: false,
    handoverMemory: initialHandoverMemory(),
    escalations: [],
    team: initialTeam(),
    items: ["Guideline app", "Coffee", "ABG kit"],
    resources: initialResources(),
    log: [
      {
        minute: 0,
        text: "Night handover complete. You have the medical bleep.",
        tone: "neutral",
      },
    ],
    ended: false,
  };
  const [activeTasks, rngSeed] = startingTasks(base);
  return {
    ...base,
    rngSeed,
    activeTasks,
    activePagerIds: activeTasks.map((task) => task.id),
  };
}

export function startNight(
  seed: number,
  site: Site = "bridge",
  difficulty: Difficulty = "standard",
): GameState {
  const state = initialGameState(seed);
  const ward = sites[site].ward;
  const tasks = [makeTask(opening(site), state), ...state.activeTasks.slice(1)];
  return {
    ...state,
    site,
    emergencyOrder: [...units.slice(seed % 3), ...units.slice(0, seed % 3)],
    nextEmergencyAt: 55 + (seed % 15),
    difficulty,
    activeTasks: tasks,
    activePagerIds: tasks.map((t) => t.id),
    hospitalPressure: state.hospitalPressure - pace[difficulty],
    nextTaskSpawnAt: 32 + pace[difficulty],
    wardAcuity: {
      ...state.wardAcuity,
      [ward]: { level: 65, unresolvedRisk: 35 },
    },
    log: [
      {
        minute: 0,
        text:
          sites[site].name +
          " · " +
          sites[site].theme +
          ". Attend the opening call or check your other deadlines first.",
      },
    ],
  };
}

export function applyConsequence(
  state: GameState,
  consequence: Consequence,
): GameState {
  const datixFired = (consequence.datix ?? 0) > 0;
  return checkEnding({
    ...state,
    minute: Math.max(0, state.minute + (consequence.time ?? 0)),
    stamina: clamp(state.stamina + (consequence.stamina ?? 0)),
    focus: clamp(state.focus + (consequence.focus ?? 0)),
    reputation: clamp(state.reputation + (consequence.reputation ?? 0)),
    patientSafety: clamp(
      state.patientSafety + (consequence.patientSafety ?? 0),
    ),
    pagerBacklog: Math.max(
      0,
      state.pagerBacklog + (consequence.pagerBacklog ?? 0),
    ),
    clinicalConfidence: clamp(
      state.clinicalConfidence + (consequence.clinicalConfidence ?? 0),
    ),
    caffeine: clamp(state.caffeine + (consequence.caffeine ?? 0)),
    score: state.score + (consequence.score ?? 0),
    handoverQuality: clamp(
      state.handoverQuality + (consequence.handoverQuality ?? 0),
    ),
    emergenciesHandled:
      state.emergenciesHandled + (consequence.emergenciesHandled ?? 0),
    patientsStabilised:
      state.patientsStabilised + (consequence.patientsStabilised ?? 0),
    dangerousDelays: state.dangerousDelays + (consequence.dangerousDelays ?? 0),
    inappropriateAvoided:
      state.inappropriateAvoided + (consequence.inappropriateAvoided ?? 0),
    breaksTaken: state.breaksTaken + (consequence.breaksTaken ?? 0),
    datix: state.datix + (consequence.datix ?? 0),
    consultantEscalations:
      state.consultantEscalations + (consequence.consultantEscalations ?? 0),
    chaosSurvived: state.chaosSurvived + (consequence.chaosSurvived ?? 0),
    datixAlert: datixFired ? true : state.datixAlert,
  });
}

export function dismissDatixAlert(state: GameState): GameState {
  const next = addLog(
    { ...state, datixAlert: undefined, minute: state.minute + 3 },
    "Datix form submitted. That's 3 minutes you'll never get back.",
    "bad",
  );
  return checkEnding(runShiftDirector(next, 3));
}

export function addLog(
  state: GameState,
  text: string,
  tone: ShiftLogEntry["tone"] = "neutral",
): GameState {
  return {
    ...state,
    log: [{ minute: state.minute, text, tone }, ...state.log].slice(0, 20),
  };
}

function remember(
  state: GameState,
  updates: Partial<HandoverMemory>,
): GameState {
  return {
    ...state,
    handoverMemory: {
      notableRisks: uniqueItems([
        ...state.handoverMemory.notableRisks,
        ...(updates.notableRisks ?? []),
      ]).slice(-12),
      unresolvedRisks: uniqueItems([
        ...state.handoverMemory.unresolvedRisks,
        ...(updates.unresolvedRisks ?? []),
      ]).slice(-12),
      clarifiedRisks: uniqueItems([
        ...state.handoverMemory.clarifiedRisks,
        ...(updates.clarifiedRisks ?? []),
      ]).slice(-12),
      escalations: uniqueItems([
        ...state.handoverMemory.escalations,
        ...(updates.escalations ?? []),
      ]).slice(-12),
      deteriorations: uniqueItems([
        ...state.handoverMemory.deteriorations,
        ...(updates.deteriorations ?? []),
      ]).slice(-12),
      wardHotSpots: uniqueItems([
        ...state.handoverMemory.wardHotSpots,
        ...(updates.wardHotSpots ?? []),
      ]).slice(-8),
      delegatedJobs: uniqueItems([
        ...state.handoverMemory.delegatedJobs,
        ...(updates.delegatedJobs ?? []),
      ]).slice(-12),
      markedTasks: uniqueItems([
        ...state.handoverMemory.markedTasks,
        ...(updates.markedTasks ?? []),
      ]).slice(-12),
      resolvedEncounters: uniqueItems([
        ...state.handoverMemory.resolvedEncounters,
        ...(updates.resolvedEncounters ?? []),
      ]).slice(-12),
    },
  };
}

function removeRememberedUnresolved(
  state: GameState,
  task: ActiveTask,
): GameState {
  return {
    ...state,
    handoverMemory: {
      ...state.handoverMemory,
      unresolvedRisks: state.handoverMemory.unresolvedRisks.filter(
        (item) => item !== task.message,
      ),
    },
  };
}

function alterWardMomentum(
  state: GameState,
  locationId: LocationId,
  pressureDelta: number,
  tags: WardMomentumState["tags"] = [],
  removeTags: WardMomentumState["tags"] = [],
): GameState {
  const current = state.wardMomentum[locationId];
  const nextTags = uniqueItems([
    ...current.tags.filter((tag) => !removeTags.includes(tag)),
    ...tags,
  ]);
  return {
    ...state,
    wardMomentum: {
      ...state.wardMomentum,
      [locationId]: {
        tags: nextTags,
        pressure: clamp(current.pressure + pressureDelta),
        lastShiftedAt: state.minute,
      },
    },
  };
}

function momentumTagsForTask(task: ActiveTask): WardMomentumState["tags"] {
  if (task.source === "system") return ["systemBlocked"];
  if (task.regSense || task.vague || task.category === "ambiguous")
    return ["quietlyUnsafe"];
  if (["critical", "high"].includes(task.trueUrgency)) return ["fragile"];
  if (task.locationId === "mau") return ["flow"];
  return [];
}

function taskRiskLabel(task: ActiveTask): string {
  return `${task.message} (${locations.find((location) => location.id === task.locationId)?.name ?? task.locationId})`;
}

export function handoverMemoryScore(state: GameState): number {
  const memory = state.handoverMemory;
  const markedLiveTasks = state.activeTasks.filter(
    (task) => task.markedForHandover,
  ).length;
  return clamp(
    state.handoverQuality +
      memory.markedTasks.length * 2 +
      memory.clarifiedRisks.length * 3 +
      memory.escalations.length * 3 +
      memory.resolvedEncounters.length * 3 +
      markedLiveTasks * 4 -
      memory.deteriorations.length * 3 -
      Math.max(
        0,
        state.activeTasks.filter(
          (task) =>
            ["critical", "high"].includes(task.trueUrgency) &&
            !task.markedForHandover,
        ).length - 1,
      ) *
        5,
  );
}

export function handoverDebrief(state: GameState): string[] {
  const memory = state.handoverMemory;
  const strongest =
    memory.escalations[0] ??
    memory.clarifiedRisks[0] ??
    memory.resolvedEncounters[0] ??
    "No reviews recorded.";
  const unresolved = state.activeTasks.find((task) =>
    ["critical", "high", "medium"].includes(task.trueUrgency),
  );
  const delegation = state.team.reduce(
    (best, member) =>
      member.recentDelegations > best.recentDelegations ? member : best,
    state.team[0],
  );
  const hotWard = locations.reduce((best, location) => {
    const bestPressure =
      state.wardMomentum[best.id].pressure + state.wardAcuity[best.id].level;
    const pressure =
      state.wardMomentum[location.id].pressure +
      state.wardAcuity[location.id].level;
    return pressure > bestPressure ? location : best;
  }, locations[0]);
  return [
    `Strongest handover point: ${strongest}`,
    unresolved
      ? `Unresolved risk: ${unresolved.markedForHandover ? "flagged" : "not clearly flagged"} - ${unresolved.message}`
      : "No outstanding high or medium risk calls.",
    `Delegation pattern: ${delegation.name} carried ${delegation.recentDelegations} job${delegation.recentDelegations === 1 ? "" : "s"}; trust ${delegation.trust}, fatigue ${delegation.fatigue}.`,
    `Busiest ward — ${hotWard.name}. Acuity ${state.wardAcuity[hotWard.id].level}/100.`,
  ];
}

function fallbackPagerTasks(state: GameState): ActiveTask[] {
  const taskIds = new Set(state.activeTasks.map((task) => task.id));
  return state.activePagerIds
    .filter((id) => !taskIds.has(id))
    .map((id) => {
      const event = pagerEvents.find((pager) => pager.id === id);
      const template = taskTemplates.find((item) => item.id === id);
      if (!event || !template) return undefined;
      return makeTask(template, state, event.id);
    })
    .filter(Boolean) as ActiveTask[];
}

export type BleepOrder = "priority" | "deadline";

export function visibleRisk(task: ActiveTask) {
  return task.intelLevel === 0 ? "unknown" : task.trueUrgency;
}

// Give unassessed calls a consistent place without leaking their hidden risk.
const priority = {
  critical: 0,
  high: 1,
  unknown: 2,
  medium: 3,
  low: 4,
  nonsense: 5,
};

export function liveTasks(
  state: GameState,
  order: BleepOrder = "priority",
): ActiveTask[] {
  return [...state.activeTasks, ...fallbackPagerTasks(state)]
    .filter((t) => t.reviewAt == null)
    .sort((a, b) => {
      if (!!a.emergency !== !!b.emergency) return a.emergency ? -1 : 1;
      if (!!a.overdue !== !!b.overdue) return a.overdue ? -1 : 1;
      const byRisk = priority[visibleRisk(a)] - priority[visibleRisk(b)];
      const byTime = a.dueAt - b.dueAt;
      if (order === "deadline") {
        const timed = (task: ActiveTask) =>
          !["low", "nonsense"].includes(visibleRisk(task));
        if (timed(a) !== timed(b)) return timed(a) ? -1 : 1;
      }
      return order === "deadline" ? byTime || byRisk : byRisk || byTime;
    });
}

export function activePagers(state: GameState): ActivePager[] {
  return liveTasks(state).map((task) => ({
    id: task.id,
    locationId: task.locationId,
    message: task.message,
    sender: task.sender,
    claimedUrgency: task.claimedUrgency,
    trueUrgency: task.trueUrgency,
    timeToDeterioration: Math.max(0, task.dueAt - state.minute),
    category: task.category,
    encounterId: task.encounterId,
    ignored: task.ignored,
    handledWell: task.handledWell,
    age: state.minute - task.createdAt,
    deferred: task.deferred,
  }));
}

function syncLegacyPagerIds(state: GameState): GameState {
  return {
    ...state,
    activePagerIds: state.activeTasks
      .filter((t) => t.reviewAt == null)
      .map((task) => task.id),
    deferredPagerIds: state.activeTasks
      .filter((t) => t.reviewAt != null)
      .map((t) => t.id),
    pagerBacklog: state.activeTasks.filter((task) => task.source !== "treat")
      .length,
  };
}

function updateTeamAvailability(state: GameState): GameState {
  for (const member of state.team) {
    if (!member.assignment || member.busyUntil > state.minute) continue;
    const { message, success } = member.assignment;
    const colleague = colleagues[member.id];
    state = addLog(
      {
        ...state,
        teamReturns: (state.teamReturns ?? 0) + Number(success),
        hospitalPressure: clamp(state.hospitalPressure + (success ? -3 : 3)),
      },
      colleague.name +
        " · " +
        (success
          ? colleague.reply + " Pressure −3."
          : "I needed more support on that one. Pressure +3.") +
        " " +
        message,
      success ? "good" : "bad",
    );
  }
  return {
    ...state,
    team: state.team.map((member) =>
      member.busyUntil <= state.minute
        ? {
            ...member,
            assignment: undefined,
            busyUntil: 0,
            fatigue: clamp(member.fatigue - 2),
          }
        : member,
    ),
  };
}

export function isTeamMemberAvailable(
  state: GameState,
  memberId: TeamMemberId,
): boolean {
  const member = state.team.find((item) => item.id === memberId);
  return Boolean(member && member.busyUntil <= state.minute);
}

export function delegationDuration(
  task: ActiveTask,
  memberId: TeamMemberId,
): number {
  const explicit = task.delegationDuration?.[memberId];
  if (explicit) return Math.max(20, Math.min(34, explicit));
  const base =
    task.trueUrgency === "critical"
      ? 30
      : task.trueUrgency === "high"
        ? 28
        : task.trueUrgency === "medium"
          ? 24
          : 20;
  const adjusted =
    memberId === "locum_no_login" && task.encounterId
      ? base - 3
      : memberId === "locum_no_login" &&
          (task.source === "system" ||
            ["routine", "inappropriate"].includes(task.category))
        ? base + 6
        : memberId === "bed_manager" && task.source === "system"
          ? base - 3
          : memberId === "bed_manager"
            ? base + 4
            : memberId === "trusted_fy2"
              ? base - 2
              : base;
  return Math.max(20, Math.min(34, adjusted));
}

export function adjustedDelegationDuration(
  state: GameState,
  task: ActiveTask,
  memberId: TeamMemberId,
): number {
  const member = state.team.find((item) => item.id === memberId);
  const base = task.intelLevel === 0 ? 28 : delegationDuration(task, memberId);
  if (!member) return base;
  const trustAdjustment = member.trust >= 70 ? -3 : member.trust < 40 ? 4 : 0;
  const fatigueAdjustment =
    member.fatigue >= 65 ? 5 : member.fatigue >= 45 ? 2 : 0;
  const intelAdjustment =
    task.intelLevel >= 2 ? -4 : task.intelLevel >= 1 ? -2 : 2;
  return Math.max(
    20,
    Math.min(40, base + trustAdjustment + fatigueAdjustment + intelAdjustment),
  );
}

export function isDelegationAppropriate(
  task: ActiveTask,
  memberId: TeamMemberId,
): boolean {
  if (task.delegableTo?.includes(memberId)) return true;
  if (task.riskyDelegateTo?.includes(memberId)) return false;
  if (task.regSense || task.source === "reg_sense") return false;
  if (task.trueUrgency === "critical") return false;
  if (memberId === "fy1")
    return (
      ["low", "nonsense"].includes(task.trueUrgency) ||
      (task.trueUrgency === "medium" &&
        ["routine", "inappropriate", "absurd"].includes(task.category)) ||
      (task.trueUrgency === "high" && task.category === "routine")
    );
  if (memberId === "trusted_fy2") return task.category !== "emergency";
  if (memberId === "locum_no_login")
    return (
      Boolean(task.encounterId) ||
      task.source === "system" ||
      task.trueUrgency === "medium"
    );
  if (memberId === "bed_manager")
    return (
      task.source === "system" ||
      ["routine", "inappropriate", "absurd"].includes(task.category) ||
      task.locationId === "mau"
    );
  return false;
}

function pressureReliefForTask(task: ActiveTask): number {
  const urgencyRelief =
    task.trueUrgency === "critical"
      ? 14
      : task.trueUrgency === "high"
        ? 10
        : task.trueUrgency === "medium"
          ? 6
          : task.trueUrgency === "low"
            ? 3
            : 2;
  const systemsRelief = task.source === "system" ? 3 : 0;
  const regSenseRelief = task.regSense ? 3 : 0;
  return urgencyRelief + systemsRelief + regSenseRelief;
}

function pressureDeltaForEncounterChoice(choice: EncounterChoice): number {
  if (choice.unsafe) return 8;
  return choice.id === "best" ? -12 : -6;
}

function alterWardAcuity(
  state: GameState,
  locationId: LocationId,
  levelDelta: number,
  riskDelta: number,
): GameState {
  const current = state.wardAcuity[locationId];
  return {
    ...state,
    wardAcuity: {
      ...state.wardAcuity,
      [locationId]: {
        level: clamp(current.level + levelDelta),
        unresolvedRisk: clamp(current.unresolvedRisk + riskDelta),
      },
    },
  };
}

function refreshOversightAt(
  state: GameState,
  locationId: LocationId,
  amount: number,
): GameState {
  const wasStale = state.minute - state.locationLastVisited[locationId] > 28;
  const acuity = state.wardAcuity[locationId];
  const pressureRelief = wasStale
    ? 4
    : acuity.level > 55 || acuity.unresolvedRisk > 30
      ? 3
      : amount >= 8
        ? 2
        : 1;
  const next = {
    ...state,
    oversight: clamp(state.oversight + amount),
    hospitalPressure: clamp(state.hospitalPressure - pressureRelief),
    locationLastVisited: {
      ...state.locationLastVisited,
      [locationId]: state.minute,
    },
  };
  return alterWardAcuity(
    next,
    locationId,
    wasStale ? -6 : -3,
    wasStale ? -4 : -2,
  );
}

function staleLocations(state: GameState): LocationId[] {
  return clinicalLocations.filter(
    (locationId) => state.minute - state.locationLastVisited[locationId] > 28,
  );
}

function applyOversightPressure(
  state: GameState,
  elapsedMinutes: number,
): GameState {
  const stale = staleLocations(state);
  const currentAreaFocusPenalty = elapsedMinutes >= 8 ? 1 : 0;
  const rawLoss =
    Math.ceil(elapsedMinutes / 10) +
    Math.floor(stale.length / 3) +
    currentAreaFocusPenalty;
  const oversightLoss =
    state.shiftPhase === "pre_handover" ? Math.floor(rawLoss / 2) : rawLoss;
  let next = {
    ...state,
    oversight: clamp(state.oversight - oversightLoss),
    hospitalPressure: clamp(
      state.hospitalPressure +
        Math.floor(stale.length / 4) +
        (state.oversight < 35 ? 4 : 0),
    ),
  };

  for (const locationId of stale.slice(0, 4)) {
    next = alterWardAcuity(next, locationId, state.oversight < 45 ? 2 : 1, 1);
  }
  return next;
}

function candidateTemplates(state: GameState): TaskTemplate[] {
  const activeTemplateIds = new Set(
    state.activeTasks.map((task) => task.templateId),
  );
  const phase = shiftPhaseFor(state.minute);
  return taskTemplates
    .filter(
      (template) =>
        !template.id.startsWith("unit_") && !activeTemplateIds.has(template.id),
    )
    .filter((template) => !template.phases || template.phases.includes(phase))
    .map((template) => {
      const localBonus = template.locationId === state.locationId ? 5 : 0;
      const acuityBonus = Math.floor(
        state.wardAcuity[template.locationId].level / 18,
      );
      const momentum = state.wardMomentum[template.locationId];
      const momentumBonus =
        Math.floor(momentum.pressure / 8) +
        (momentum.tags.includes("systemBlocked") && template.source === "system"
          ? 6
          : 0) +
        (momentum.tags.includes("quietlyUnsafe") &&
        (template.vague || template.category === "ambiguous")
          ? 6
          : 0) +
        (momentum.tags.includes("fragile") &&
        ["critical", "high"].includes(template.trueUrgency)
          ? 6
          : 0);
      const pressureBonus =
        state.hospitalPressure > 65 &&
        ["critical", "high"].includes(template.trueUrgency)
          ? 4
          : 0;
      const regSenseBonus =
        template.regSense && state.regSense > 35
          ? state.shiftPhase === "deep"
            ? 2
            : 3
          : 0;
      return {
        ...template,
        weight:
          template.weight +
          localBonus +
          acuityBonus +
          momentumBonus +
          pressureBonus +
          regSenseBonus,
      };
    });
}

function nextSpawnDelay(state: GameState, seed: number): [number, number] {
  const phase = shiftPhaseFor(state.minute);
  const [roll, nextSeed] = nextRandom(seed);
  const range =
    phase === "early" ? [25, 45] : phase === "deep" ? [18, 35] : [15, 30];
  const pressureAdjustment =
    state.hospitalPressure > 70 || state.oversight < 35
      ? -8
      : state.hospitalPressure < 35 && state.oversight > 65
        ? 6
        : 0;
  const delay = Math.max(
    10,
    Math.round(
      range[0] +
        roll * (range[1] - range[0]) +
        pressureAdjustment +
        pace[state.difficulty ?? "standard"],
    ),
  );
  return [delay, nextSeed];
}

export function spawnTask(state: GameState): GameState {
  const [template, rngSeed] =
    state.site &&
    state.minute >= 180 &&
    !state.completedTaskIds.includes("midnight_" + state.site)
      ? ([midnightCall(state.site, !!state.closedLoop), state.rngSeed] as const)
      : chooseWeighted(candidateTemplates(state), state.rngSeed);
  if (!template) return { ...state, rngSeed };
  const taskId = `${template.id}-${state.minute}-${rngSeed}`;
  const task = makeTask(template, { ...state, rngSeed }, taskId);
  const next = syncLegacyPagerIds(
    resolveBirdTaskStatus(
      {
        ...state,
        rngSeed,
        activeTasks: [...state.activeTasks, task],
        completedTaskIds: [
          ...new Set([...state.completedTaskIds, template.id]),
        ],
        hospitalPressure: clamp(state.hospitalPressure + 8),
        regSense: clamp(state.regSense + (task.regSense ? 6 : 1)),
      },
      task,
      "sighted",
    ),
  );
  const label = task.regSense
    ? "Reg Sense"
    : task.source === "handover"
      ? "Handover"
      : task.source === "system"
        ? "System"
        : "Bleep";
  return addLog(
    next,
    `${label}: ${task.message} (pressure +8)`,
    visibleRisk(task) === "critical" ? "bad" : "neutral",
  );
}

function deteriorateTask(state: GameState, task: ActiveTask): GameState {
  if (task.penaltyApplied) return state;
  const severityMultiplier = Math.min(
    1.5,
    Math.max(1, state.wardAcuity[task.locationId].level / 45),
  );
  const momentum = state.wardMomentum[task.locationId];
  const momentumMultiplier =
    momentum.tags.includes("fragile") || momentum.tags.includes("quietlyUnsafe")
      ? 1.25
      : 1;
  const amplified = {
    ...task.ignored,
    patientSafety: Math.round(
      (task.ignored.patientSafety ?? 0) *
        severityMultiplier *
        momentumMultiplier,
    ),
    dangerousDelays:
      task.trueUrgency === "critical" || task.trueUrgency === "high"
        ? Math.max(1, task.ignored.dangerousDelays ?? 0)
        : task.ignored.dangerousDelays,
    datix: ["critical", "high", "medium"].includes(task.trueUrgency)
      ? Math.max(1, task.ignored.datix ?? 0)
      : task.ignored.datix,
  };
  let next = applyConsequence(state, amplified);
  next = {
    ...next,
    activeTasks: next.activeTasks.map((item) =>
      item.id === task.id
        ? {
            ...item,
            status: "deteriorated",
            deterioratedAt: next.minute,
            penaltyApplied: true,
            lastUpdatedAt: next.minute,
          }
        : item,
    ),
    hospitalPressure: clamp(next.hospitalPressure + 8),
    regSense: task.regSense ? clamp(next.regSense - 8) : next.regSense,
  };
  next = resolveBirdTaskStatus(next, task, "loose");
  next = alterWardAcuity(next, task.locationId, 12, 16);
  next = alterWardMomentum(next, task.locationId, 12, [
    "fragile",
    "quietlyUnsafe",
  ]);
  next = remember(next, {
    deteriorations: [taskRiskLabel(task)],
    unresolvedRisks: [task.message],
    wardHotSpots: [task.locationId],
  });
  if (task.regSense && task.encounterId) {
    return addLog(
      syncLegacyPagerIds(next),
      `Reg Sense missed: ${task.message}. It is now overdue and unsafe.`,
      "bad",
    );
  }
  return addLog(
    syncLegacyPagerIds(next),
    `Delayed: ${task.message}. The situation deteriorated.`,
    "bad",
  );
}

export function pendingEmergency(state: GameState) {
  return state.ended ? undefined : state.activeTasks.find((t) => t.emergency);
}

function ringEmergency(state: GameState): GameState {
  const [ward, ...rest] = state.emergencyOrder ?? [];
  if (
    !ward ||
    state.nextEmergencyAt == null ||
    state.minute < state.nextEmergencyAt ||
    state.minute >= SHIFT_LENGTH ||
    pendingEmergency(state)
  )
    return state;
  const available = unitCases.filter(
    (c) =>
      c.task.locationId === ward &&
      c.encounter.id !== state.activeEncounterId &&
      !state.interrupted?.some((i) => i.activeEncounterId === c.encounter.id),
  );
  const unseen = available.filter(
    (c) => !state.completedEncounterIds.includes(c.encounter.id),
  );
  const pool = unseen.length ? unseen : available;
  if (!pool.length) return state;
  const [roll, rngSeed] = nextRandom(state.rngSeed);
  const { task } = pool[Math.floor(roll * pool.length)];
  const call = {
    ...makeTask(task, state, task.id + "-" + state.minute),
    emergency: true,
    intelLevel: 2 as const,
  };
  return addLog(
    {
      ...state,
      activeTasks: [call, ...state.activeTasks],
      rngSeed,
      emergencyOrder: rest,
      nextEmergencyAt: rest.length
        ? state.minute + 175 + (rngSeed % 55)
        : undefined,
    },
    "Emergency bleep · " + call.sender + " · " + call.message,
    "bad",
  );
}

export function attendEmergency(state: GameState): GameState {
  const task = pendingEmergency(state);
  if (!task) return state;
  const {
    locationId,
    activeEncounterId,
    activeEncounterStepId,
    attendedTask,
    referral,
    caseSupport,
  } = state;
  const interrupted = [...(state.interrupted ?? [])];
  if (activeEncounterId)
    interrupted.push({
      locationId,
      activeEncounterId,
      activeEncounterStepId,
      attendedTask,
      referral,
      caseSupport,
      encounterSeed: state.encounterSeed ?? state.rngSeed,
    });
  const id = task.encounterId ?? "call:" + task.templateId;
  let next = takeOffStack(state, task);
  next = advanceTime(
    {
      ...next,
      interrupted,
      activeEncounterId: id,
      encounterSeed: next.rngSeed,
      activeEncounterStepId: firstEncounterStepId(id),
      locationId: task.locationId,
      attendedTask: task,
      referral: undefined,
      caseSupport: task.support,
    },
    locationId === task.locationId ? 1 : 2,
  );
  return addLog(
    refreshOversightAt(next, task.locationId, 8),
    "Emergency review · " +
      task.sender +
      (activeEncounterId ? " · Previous case paused." : ""),
  );
}

export function sendEmergencyTeam(state: GameState): GameState {
  const task = pendingEmergency(state);
  if (
    !task ||
    !state.activeEncounterId ||
    (state.coverBusyUntil ?? 0) > state.minute
  )
    return state;
  let next = removeTask(state, task);
  next = remember(
    { ...next, coverBusyUntil: state.minute + 45 },
    { escalations: ["Emergency team took over · " + task.message] },
  );
  return addLog(
    advanceTime(next, 1),
    "Emergency team has taken over from " +
      task.sender +
      ". You’re staying here. Cover available again at " +
      formatClock(state.minute + 45) +
      ".",
  );
}

function resumeInterrupted(state: GameState): GameState {
  const paused = state.interrupted?.at(-1);
  if (!paused || state.ended) return state;
  const restored = {
    ...state,
    ...paused,
    interrupted: state.interrupted?.slice(0, -1),
  };
  const next = advanceTime(
    restored,
    paused.locationId === state.locationId ? 1 : 3,
  );
  return addLog(
    refreshOversightAt(next, paused.locationId, 4),
    "Back to " + currentEncounter(next)?.title + ".",
  );
}

export function recallTask(state: GameState, id: string): GameState {
  const task = state.activeTasks.find((t) => t.id === id);
  if (!task?.reviewAt || state.ended || pendingEmergency(state)) return state;
  return addLog(
    syncLegacyPagerIds({
      ...state,
      activeTasks: state.activeTasks.map((t) =>
        t.id === id
          ? { ...t, deferred: false, reviewAt: undefined, status: "new" }
          : t,
      ),
    }),
    "Back on your list · " + task.message,
  );
}

function checkPromises(state: GameState): GameState {
  let next = state;
  for (const t of state.activeTasks) {
    if (t.promisedAt == null || t.emergency) continue;
    const late = next.minute >= t.promisedAt + 5 && !t.overdue;
    const crash =
      t.status === "deteriorated" &&
      ["high", "critical"].includes(t.trueUrgency);
    const ring =
      t.reviewAt != null &&
      (next.minute >= t.reviewAt || t.status === "deteriorated");
    if (!ring && !late && !crash) continue;
    const line = crash
      ? "They’ve deteriorated. We need you here now."
      : late
        ? "You said " + formatClock(t.promisedAt) + ". We’re still waiting."
        : t.status === "deteriorated"
          ? "They’re worse. We can’t wait."
          : "You asked me to bleep you back.";
    if (late) next = applyConsequence(next, { reputation: -3 });
    next = addLog(
      {
        ...next,
        activeTasks: next.activeTasks.map((task) =>
          task.id !== t.id
            ? task
            : {
                ...task,
                deferred: false,
                reviewAt: undefined,
                overdue: t.overdue || late,
                emergency: crash,
                status: task.status === "deferred" ? "new" : task.status,
                lastUpdatedAt: next.minute,
              },
        ),
      },
      t.sender + " · “" + line + "”",
      crash || late ? "bad" : "neutral",
    );
  }
  return next;
}

function tickTaskDeterioration(state: GameState): GameState {
  let next = state;
  for (const task of [...next.activeTasks]) {
    if (
      next.minute >= task.dueAt &&
      ["critical", "high", "medium"].includes(task.trueUrgency)
    ) {
      next = deteriorateTask(next, task);
    }
  }
  return syncLegacyPagerIds(next);
}

export function runShiftDirector(
  state: GameState,
  elapsedMinutes: number,
): GameState {
  if (state.ended) return state;
  const highRiskTasks = state.activeTasks.filter((task) =>
    ["critical", "high"].includes(task.trueUrgency),
  ).length;
  const quietWellControlled =
    state.activeTasks.length <= 1 &&
    highRiskTasks === 0 &&
    state.oversight > 60;
  const passivePressure =
    Math.ceil(elapsedMinutes / 8) +
    Math.max(0, state.activeTasks.length - 3) +
    (state.locationId === "mess" && state.activeTasks.length > 0 ? 6 : 0) -
    (quietWellControlled ? Math.ceil(elapsedMinutes / 15) : 0);
  let next = updateTeamAvailability({
    ...state,
    shiftPhase: shiftPhaseFor(state.minute),
    hospitalPressure: clamp(state.hospitalPressure + passivePressure),
    regSense: clamp(state.regSense + Math.ceil(elapsedMinutes / 8)),
  });
  next = applyOversightPressure(next, elapsedMinutes);

  for (const locationId of clinicalLocations) {
    const activeHere = next.activeTasks.filter(
      (task) => task.locationId === locationId,
    ).length;
    if (activeHere > 0)
      next = alterWardAcuity(next, locationId, activeHere, activeHere * 2);
    if (activeHere > 0)
      next = alterWardMomentum(
        next,
        locationId,
        Math.ceil(activeHere / 2),
        activeHere >= 2 ? ["fragile"] : [],
      );
  }

  next = checkPromises(tickTaskDeterioration(checkArrivals(next)));
  if (
    !next.ended &&
    next.followUp &&
    next.minute >= next.followUp.due &&
    next.minute < SHIFT_LENGTH
  ) {
    const { site, outcome } = next.followUp;
    const task = {
      ...makeTask(opening(site, outcome), next),
      emergency: outcome === "urgent",
    };
    next = addLog(
      {
        ...next,
        followUp: undefined,
        activeTasks: [...next.activeTasks, task],
      },
      task.message,
      outcome === "urgent" ? "bad" : "good",
    );
  }
  next = ringEmergency(next);
  while (
    !next.ended &&
    !pendingEmergency(next) &&
    !next.activeEncounterId &&
    next.minute < SHIFT_LENGTH &&
    next.minute >= next.nextTaskSpawnAt
  ) {
    next = spawnTask(next);
    const [delay, rngSeed] = nextSpawnDelay(next, next.rngSeed);
    next = { ...next, rngSeed, nextTaskSpawnAt: next.minute + delay };
  }
  return checkEnding(syncLegacyPagerIds(next));
}

export function spawnPager(state: GameState): GameState {
  return spawnTask(state);
}

function triggerLocationEncounter(state: GameState): GameState {
  // Let the player deal with the ward's actual calls before ambient cases.
  if (
    state.activeTasks.some(
      (t) => t.source !== "treat" && t.locationId === state.locationId,
    )
  )
    return state;
  if (state.activeEncounterId || state.ended || pendingEmergency(state))
    return state;
  const encounter = encounters.find(
    (item) =>
      !item.id.startsWith("night_") &&
      item.id !== "consultant_grilling" &&
      item.locationId === state.locationId &&
      !state.completedEncounterIds.includes(item.id),
  );
  if (!encounter) return state;
  const next = {
    ...state,
    activeEncounterId: encounter.id,
    encounterSeed: state.rngSeed,
    activeEncounterStepId: firstEncounterStepId(encounter.id),
  };
  return addLog(
    isBirdEncounter(encounter) ? sightBirdIfNeeded(next) : next,
    `On arrival: ${encounter.title}`,
    encounter.category === "emergency" ? "bad" : "neutral",
  );
}

export function advanceTime(state: GameState, minutes: number): GameState {
  let next = applyConsequence(state, {
    time: minutes,
    stamina: -Math.ceil(minutes / 6),
    focus: -Math.max(
      0,
      Math.ceil(minutes / 8) - (state.caffeine >= 40 ? 1 : 0),
    ),
    caffeine: -Math.min(state.caffeine, minutes),
  });
  next = runShiftDirector(next, minutes);
  return checkEnding(next);
}

const treatSpawnLocations: LocationId[] = [
  "ed_resus",
  "mau",
  "respiratory",
  "cardiology",
  "elderly",
  "surgical",
  "icu",
  "radiology",
  "pharmacy",
  "estates",
];

function maybeTreatOnArrival(state: GameState): GameState {
  if (!treatSpawnLocations.includes(state.locationId)) return state;
  if (state.activeTasks.some((t) => t.source === "treat")) return state;
  const [roll, rngSeed] = nextRandom(state.rngSeed);
  const chance = 0.18 + (state.stamina < 40 ? 0.08 : 0);
  if (roll > chance) return { ...state, rngSeed };
  const candidates = treatTemplates.filter(
    (t) =>
      t.locationIds.length === 0 || t.locationIds.includes(state.locationId),
  );
  if (!candidates.length) return { ...state, rngSeed };
  const [treatRoll, nextSeed] = nextRandom(rngSeed);
  const template = candidates[Math.floor(treatRoll * candidates.length)];
  const treat: ActiveTask = {
    id: `treat-${template.id}-${state.minute}`,
    templateId: template.id,
    locationId: state.locationId,
    message: template.message,
    sender: template.flavour,
    source: "treat",
    claimedUrgency: "offered",
    trueUrgency: "low",
    category: "routine",
    createdAt: state.minute,
    seenAt: state.minute,
    lastUpdatedAt: state.minute,
    dueAt: state.minute + 999,
    status: "new",
    intelLevel: 2,
    vague: false,
    regSense: false,
    deferred: false,
    markedForHandover: false,
    ignored: {},
    handledWell: template.consequence,
    delegableTo: [],
    riskyDelegateTo: [],
    delegationDuration: {},
  };
  return addLog(
    syncLegacyPagerIds({
      ...state,
      rngSeed: nextSeed,
      activeTasks: [...state.activeTasks, treat],
    }),
    `Treat: ${treat.message}`,
    "good",
  );
}

export function acceptTreat(state: GameState, taskId: string): GameState {
  const task = findTask(state, taskId);
  if (!task || task.source !== "treat" || state.ended) return state;
  const next = applyConsequence(removeTask(state, task), task.handledWell);
  return addLog(syncLegacyPagerIds(next), `Accepted: ${task.message}`, "good");
}

export function dismissTreat(state: GameState, taskId: string): GameState {
  const task = findTask(state, taskId);
  if (!task || task.source !== "treat" || state.ended) return state;
  return addLog(
    removeTask(state, task),
    `Declined: ${task.message}`,
    "neutral",
  );
}

export function moveTo(state: GameState, locationId: LocationId): GameState {
  const current = locations.find(
    (location) => location.id === state.locationId,
  )!;
  const destination = locations.find((location) => location.id === locationId)!;
  if (
    pendingEmergency(state) ||
    !current.links.includes(locationId) ||
    state.ended ||
    state.activeEncounterId
  )
    return state;
  const friction = 0;
  let next = advanceTime(state, destination.timeCost + friction);
  if (next.ended || next.activeEncounterId) return next;
  next = { ...next, locationId };
  next = refreshOversightAt(
    next,
    locationId,
    locationId === "corridor" ? 4 : 8,
  );
  next = alterWardMomentum(next, locationId, -4, [], ["quietlyUnsafe"]);
  next = addLog(
    next,
    `Moved to ${destination.name}. ${destination.quirk}`,
    friction ? "bad" : "neutral",
  );
  next = maybeTreatOnArrival(next);
  return triggerLocationEncounter(next);
}

function findTask(state: GameState, taskId: string): ActiveTask | undefined {
  if (pendingEmergency(state)) return undefined;
  return liveTasks(state).find(
    (task) => task.id === taskId || task.templateId === taskId,
  );
}

function takeOffStack(state: GameState, task: ActiveTask): GameState {
  return syncLegacyPagerIds({
    ...state,
    activeTasks: state.activeTasks.filter((item) => item.id !== task.id),
  });
}

function recordClosure(state: GameState, task: ActiveTask): GameState {
  return removeRememberedUnresolved(
    { ...state, resolvedPagerIds: [...state.resolvedPagerIds, task.id] },
    task,
  );
}

function removeTask(state: GameState, task: ActiveTask): GameState {
  return recordClosure(takeOffStack(state, task), task);
}

export function clarifyCost(task: ActiveTask) {
  return task.vague || task.regSense ? 4 : 2;
}

export function clarifyTask(state: GameState, taskId: string): GameState {
  if (state.ended) return state;
  const task = findTask(state, taskId);
  if (!task) return state;
  if (task.intelLevel >= 2)
    return addLog(state, `Already clear enough: ${task.message}`, "neutral");
  const cost = clarifyCost(task);
  const nextIntel = Math.min(
    2,
    task.intelLevel + 1,
  ) as ActiveTask["intelLevel"];
  const activeTasks = state.activeTasks.map((item) =>
    item.id === task.id
      ? {
          ...item,
          intelLevel: nextIntel,
          clarifiedAt: state.minute + cost,
          lastUpdatedAt: state.minute + cost,
          dueAt:
            item.trueUrgency === "critical"
              ? Math.max(item.dueAt, state.minute + 8)
              : item.dueAt + (task.intelLevel === 0 ? 8 : 4),
        }
      : item,
  );
  let next = advanceTime(
    {
      ...state,
      activeTasks,
      handoverQuality: clamp(state.handoverQuality + 2),
      clinicalConfidence: clamp(state.clinicalConfidence + 2),
    },
    cost,
  );
  next = remember(next, {
    clarifiedRisks: [taskRiskLabel(task)],
    unresolvedRisks: ["critical", "high", "medium"].includes(task.trueUrgency)
      ? [task.message]
      : [],
  });
  next = alterWardMomentum(
    next,
    task.locationId,
    -2,
    task.regSense || task.vague ? ["quietlyUnsafe"] : [],
  );
  const revealText =
    nextIntel === 1 ? task.revealAtIntel1 : task.revealAtIntel2;
  const logMessage =
    revealText ??
    `Spoke to ${task.sender}. Risk assessed as ${task.trueUrgency}.`;
  return addLog(syncLegacyPagerIds(next), logMessage, "good");
}

export function markTaskForHandover(
  state: GameState,
  taskId: string,
): GameState {
  const task = findTask(state, taskId);
  if (!task || task.markedForHandover || state.ended) return state;
  const activeTasks = state.activeTasks.map((item) =>
    item.id === task.id ? { ...item, markedForHandover: true } : item,
  );
  const next = remember(
    {
      ...state,
      activeTasks,
      handoverQuality: clamp(state.handoverQuality + 3),
    },
    {
      markedTasks: [taskRiskLabel(task)],
      unresolvedRisks: ["critical", "high", "medium"].includes(task.trueUrgency)
        ? [task.message]
        : [],
    },
  );
  return addLog(
    syncLegacyPagerIds(next),
    `Marked for handover: ${task.message}`,
    "good",
  );
}

function escalationTimingForTask(
  state: GameState,
  task: ActiveTask,
): "early" | "late" | "premature" {
  const remaining = task.dueAt - state.minute;
  if (task.status === "deteriorated" || remaining <= 8) return "late";
  if (task.intelLevel < 1) return "premature";
  return "early";
}

export const targetLabels: Record<EscalationTarget, string> = {
  consultant: "Medical consultant",
  ICU: "ICU registrar",
  specialty: "Ward specialty",
  site: "Site manager",
  radiology: "Radiologist",
};
export function contactName(target: EscalationTarget, ward: LocationId) {
  if (target !== "specialty") return targetLabels[target];
  return (
    (
      {
        ccu: "Cardiology",
        cardiology: "Cardiology",
        hdu: "Critical care",
        renal_hdu: "Renal",
        respiratory: "Respiratory",
        elderly: "Geriatrics",
        surgical: "Surgical",
      } as Partial<Record<LocationId, string>>
    )[ward]?.concat(" registrar") ?? "Duty specialty registrar"
  );
}
function phoneReply(
  state: GameState,
  task: ActiveTask | undefined,
  encounter: Encounter | undefined,
  target: EscalationTarget,
  request: RequestKind,
): Support {
  const ward = task?.locationId ?? state.locationId;
  const id = task?.encounterId ?? encounter?.id;
  const unit = unitCases.find((c) => c.encounter.id === id);
  const sick = task
    ? ["critical", "high"].includes(task.trueUrgency)
    : encounter?.category === "emergency" || encounter?.category === "urgent";
  const logistics = task
    ? task.source === "system" ||
      ["lifts", "estates", "corridor", "mess"].includes(ward)
    : encounter?.category === "absurd" || encounter?.category === "routine";
  const decline = (reply: string): Support => ({
    target,
    request,
    status: "declined",
    reply,
  });
  if (target === "site" && !logistics)
    return decline(
      "I can sort beds and staffing. You need a clinician for this one.",
    );
  if (target === "radiology" && ward !== "radiology")
    return decline(
      "There’s no imaging request on my list for this patient. Talk to the treating team first.",
    );
  if (logistics && target !== "site" && target !== "radiology")
    return decline(
      "Try the site manager. They’ve got the staffing and bed lists.",
    );
  if (target === "ICU" && !sick)
    return decline(
      "What organ support do they need? Speak to your consultant first.",
    );
  if (task?.intelLevel === 0 && request !== "advice")
    return decline(
      "I need a set of observations and a reason to come. Ring the ward and call me straight back.",
    );
  if (request === "advice") {
    const clue =
      caseAdvice(id, task ? undefined : state.activeEncounterStepId) ??
      unit?.advice ??
      task?.revealAtIntel2 ??
      task?.revealAtIntel1 ??
      encounter?.investigations[0];
    return {
      target,
      request,
      status: "advice",
      reply: clue
        ? clue
        : logistics
          ? "Get the incident number and a name from the site office."
          : "Look at the trend against their baseline and check the treatment ceiling. Call back if you need me there.",
    };
  }
  if (request === "takeover") {
    if (unit || task?.emergency || (!task && state.attendedTask?.emergency))
      return decline(
        "I can come and help. You’re leading this emergency until we have a plan.",
      );
    if (target === "radiology" && !logistics)
      return decline(
        "I can report the scan, but the referring team keeps the patient.",
      );
    if (
      target === "ICU" &&
      (id?.startsWith("night_") ||
        (!task &&
          encounter?.category !== "emergency" &&
          state.attendedTask?.trueUrgency !== "critical") ||
        (task && task.trueUrgency !== "critical"))
    )
      return decline(
        "I can review them with you. We’ll need to agree what organ support they need before transfer.",
      );
    if (ward === "surgical" && target === "specialty")
      return decline("We’re in theatre. Have you tried referring to surgery?");
    if (
      target === "consultant" ||
      (target === "specialty" &&
        (sick ||
          !["cardiology", "respiratory", "elderly", "pharmacy"].includes(ward)))
    )
      return decline(
        "I can review with you. I can’t take over that patient tonight.",
      );
    if ((state.coverBusyUntil ?? 0) > state.minute)
      return decline(
        "The cover team’s tied up until " +
          formatClock(state.coverBusyUntil!) +
          ". You’ll have to keep this one.",
      );
    return {
      target,
      request,
      status: "accepted",
      reply:
        "I’ll take responsibility and update the ward. You can cross this off.",
    };
  }
  if (target === "radiology")
    return decline(
      "I can advise on the scan or take the request. I can’t leave the reporting room.",
    );
  const eta = state.minute + 6;
  return {
    target,
    request,
    status: "coming",
    eta,
    reply:
      "I’ll be there by " +
      formatClock(eta) +
      ". Stay responsible for the plan.",
  };
}

function callForHelp(
  state: GameState,
  task: ActiveTask | undefined,
  target: EscalationTarget,
  request: RequestKind,
): GameState {
  const encounter = task ? undefined : currentEncounter(state);
  const previous = task ? task.support : state.caseSupport;
  if (
    state.ended ||
    pendingEmergency(state) ||
    (!task && !encounter) ||
    encounter?.id === "consultant_grilling" ||
    (!task && state.referral && !state.referral.outcome) ||
    previous?.status === "coming" ||
    previous?.status === "arrived" ||
    (previous?.status === "advice" && request === "advice")
  )
    return state;
  const timing = task ? escalationTimingForTask(state, task) : "early";
  const support = phoneReply(state, task, encounter, target, request);
  const subject = task?.message ?? encounter!.title;
  const locationId = task?.locationId ?? state.locationId;
  const name = contactName(target, locationId);
  const accepted = support.status === "accepted";
  const record = {
    id:
      (task?.id ?? "encounter:" + encounter!.id) +
      ":" +
      state.minute +
      ":" +
      target,
    minute: state.minute,
    target,
    subject,
    locationId,
    timing,
  };
  let next = applyConsequence(state, {
    time: accepted ? 4 : 2,
    reputation: support.status === "coming" ? (timing === "early" ? 1 : -1) : 0,
    consultantEscalations: target === "consultant" ? 1 : 0,
  });
  next = { ...next, escalations: [...state.escalations, record] };
  if (accepted) {
    next = { ...next, coverBusyUntil: next.minute + 45 };
    if (task) next = removeTask(next, task);
    else {
      if (state.attendedTask) next = recordClosure(next, state.attendedTask);
      next = {
        ...next,
        activeEncounterId: undefined,
        encounterSeed: undefined,
        attendedTask: undefined,
        caseSupport: undefined,
        activeEncounterStepId: undefined,
        referral: undefined,
        completedEncounterIds: uniqueItems([
          ...next.completedEncounterIds,
          encounter!.id,
        ]),
      };
    }
  } else if (task) {
    next = {
      ...next,
      activeTasks: next.activeTasks.map((t) =>
        t.id === task.id
          ? {
              ...t,
              support,
              intelLevel: support.status === "advice" ? 2 : t.intelLevel,
            }
          : t,
      ),
    };
  } else next = { ...next, caseSupport: support };
  next = remember(next, {
    escalations: [name + " · " + support.status + " · " + subject],
  });
  next = runShiftDirector(next, accepted ? 4 : 2);
  return addLog(
    syncLegacyPagerIds(next),
    name +
      " · “" +
      support.reply +
      "”" +
      (accepted
        ? " Cover busy until " + formatClock(next.coverBusyUntil!) + "."
        : ""),
    support.status === "declined" ? "neutral" : "good",
  );
}
export function escalateTask(
  state: GameState,
  taskId: string,
  target?: EscalationTarget,
  request: RequestKind = "review",
) {
  const task = findTask(state, taskId);
  return task
    ? callForHelp(state, task, target ?? "consultant", request)
    : state;
}
export function escalateEncounter(
  state: GameState,
  target: EscalationTarget = "consultant",
  request: RequestKind = "review",
) {
  return callForHelp(state, undefined, target, request);
}
export function helpOnWay(support?: Support) {
  return support?.status === "coming" || support?.status === "arrived";
}

function checkArrivals(state: GameState): GameState {
  let next = state;
  function arrived(
    support: Support | undefined,
    ward: LocationId,
    deadline?: number,
  ) {
    if (
      support?.status !== "coming" ||
      support.eta == null ||
      support.eta > state.minute
    )
      return support;
    const inTime = deadline == null || support.eta < deadline;
    const name = contactName(support.target, ward);
    next = alterWardMomentum(
      applyConsequence(next, { patientSafety: inTime ? 3 : 0 }),
      ward,
      -6,
    );
    const reply =
      deadline == null
        ? "I’m here. We’ll review together."
        : inTime
          ? "I’ve started the review. You have another ten minutes."
          : "I got here after the patient deteriorated.";
    next = addLog(
      { ...next, hospitalPressure: clamp(next.hospitalPressure - 4) },
      name + " · “" + reply + "”",
    );
    return { ...support, status: "arrived" as const, reply };
  }
  const activeTasks = state.activeTasks.map((t) => {
    const support = arrived(t.support, t.locationId, t.dueAt);
    return support === t.support
      ? t
      : {
          ...t,
          support,
          dueAt: t.dueAt + ((support?.eta ?? Infinity) < t.dueAt ? 10 : 0),
        };
  });
  const caseSupport = arrived(state.caseSupport, state.locationId);
  const interrupted = state.interrupted?.map((i) => ({
    ...i,
    caseSupport: arrived(i.caseSupport, i.locationId),
  }));
  return { ...next, activeTasks, caseSupport, interrupted };
}

export function encounterMarked(state: GameState, encounter: Encounter) {
  return state.handoverMemory.markedTasks.some(
    (m) => m === encounter.title || m.startsWith(encounter.title + " ("),
  );
}
export function markEncounterForHandover(state: GameState): GameState {
  if (pendingEmergency(state)) return state;
  const encounter = currentEncounter(state);
  if (!encounter || encounterMarked(state, encounter) || state.ended)
    return state;
  const next = remember(
    { ...state, handoverQuality: clamp(state.handoverQuality + 4) },
    {
      markedTasks: [
        `${encounter.title} (${locations.find((location) => location.id === encounter.locationId)?.name ?? encounter.locationId})`,
      ],
      unresolvedRisks: [encounter.title],
    },
  );
  return addLog(
    next,
    `Marked active encounter for handover: ${encounter.title}`,
    "good",
  );
}

export function attendCost(state: GameState, task: ActiveTask) {
  return task.locationId === state.locationId ? 1 : 5;
}
// An encounter template may be used on multiple wards. The actual call fixes
// the location for escalation, oversight, handover and the map.
export function currentEncounter(state: GameState): Encounter | undefined {
  const id = state.activeEncounterId;
  if (!id) return undefined;
  if (id.startsWith("call:") && state.attendedTask)
    return wardCall(state.attendedTask);
  const encounter = encounters.find((e) => e.id === id);
  return encounter && { ...encounter, locationId: state.locationId };
}

export function respondToPager(state: GameState, taskId: string): GameState {
  const task = findTask(state, taskId);
  if (
    !task ||
    task.source === "treat" ||
    state.ended ||
    state.activeEncounterId
  )
    return state;
  const cost = attendCost(state, task);
  const id = task.encounterId ?? "call:" + task.templateId;
  let next = advanceTime(
    takeOffStack(resolveBirdTaskStatus(state, task, "sighted"), task),
    cost,
  );
  if (next.ended || next.activeEncounterId)
    return syncLegacyPagerIds({
      ...next,
      activeTasks: [...next.activeTasks, task],
    });
  next = {
    ...next,
    locationId: task.locationId,
    attendedTask: task,
    caseSupport: task.support,
    activeEncounterId: id,
    encounterSeed: next.rngSeed,
    activeEncounterStepId: firstEncounterStepId(id),
    referral: undefined,
  };
  next = refreshOversightAt(
    checkArrivals(next),
    task.locationId,
    task.regSense ? 10 : 7,
  );
  next = remember(next, { notableRisks: [taskRiskLabel(task)] });
  const ward = locations.find((l) => l.id === task.locationId)!.name;
  return addLog(
    next,
    state.locationId === task.locationId
      ? "Already here · " + task.sender
      : "Arrived at " + ward + " · " + task.sender,
  );
}

export function deferPager(
  state: GameState,
  taskId: string,
  minutes: 15 | 30 | 60 = 15,
): GameState {
  if (state.ended) return state;
  const task = findTask(state, taskId);
  if (
    !task ||
    task.penaltyApplied ||
    task.promisedAt != null ||
    task.source === "treat"
  )
    return state;
  const promisedAt = state.minute + minutes;
  const vaguePenalty =
    task.intelLevel === 0 &&
    (task.vague ||
      task.regSense ||
      ["critical", "high"].includes(task.trueUrgency))
      ? 5
      : 0;
  const activeTasks = state.activeTasks.map((item) =>
    item.id === task.id
      ? {
          ...item,
          deferred: true,
          status: "deferred" as const,
          lastUpdatedAt: state.minute,
          reviewAt: promisedAt,
          promisedAt,
        }
      : item,
  );
  let next = advanceTime(
    {
      ...state,
      activeTasks,
      deferredPagerIds: [...new Set([...state.deferredPagerIds, task.id])],
      hospitalPressure: clamp(
        state.hospitalPressure + 4 + (vaguePenalty ? 2 : 0),
      ),
    },
    1,
  );
  next = alterWardAcuity(
    next,
    task.locationId,
    3 + (vaguePenalty ? 2 : 0),
    4 + vaguePenalty,
  );
  next = alterWardMomentum(
    next,
    task.locationId,
    4 + vaguePenalty,
    momentumTagsForTask(task),
  );
  if (vaguePenalty)
    next = remember(next, {
      unresolvedRisks: [task.message],
      wardHotSpots: [task.locationId],
    });
  return addLog(
    next,
    `Review promised at ${formatClock(promisedAt)} · ${task.message}`,
    task.trueUrgency === "critical" ? "bad" : "neutral",
  );
}

export function ignorePager(state: GameState, taskId: string): GameState {
  const task = findTask(state, taskId);
  if (!task || state.ended) return state;
  let next = applyConsequence(state, task.ignored);
  next = resolveBirdTaskStatus(next, task, "loose");
  next = removeTask(next, task);
  next = alterWardAcuity(
    next,
    task.locationId,
    ["critical", "high"].includes(task.trueUrgency) ? 10 : 3,
    task.vague ? 10 : 5,
  );
  next = alterWardMomentum(
    next,
    task.locationId,
    ["critical", "high"].includes(task.trueUrgency) ? 12 : 5,
    momentumTagsForTask(task),
  );
  next = {
    ...next,
    hospitalPressure: clamp(
      next.hospitalPressure + (task.trueUrgency === "nonsense" ? -2 : 6),
    ),
  };
  if (["critical", "high", "medium"].includes(task.trueUrgency))
    next = remember(next, {
      unresolvedRisks: [task.message],
      deteriorations: [taskRiskLabel(task)],
      wardHotSpots: [task.locationId],
    });
  if (task.ignored.time) next = runShiftDirector(next, task.ignored.time);
  const tone = ["critical", "high", "medium"].includes(task.trueUrgency)
    ? "bad"
    : "neutral";
  return addLog(next, `Ignored: ${task.message}`, tone);
}

export function delegatePager(
  state: GameState,
  taskId: string,
  memberId: TeamMemberId = "trusted_fy2",
): GameState {
  const task = findTask(state, taskId);
  if (!task || state.ended) return state;
  const member = state.team.find((item) => item.id === memberId);
  if (!member || member.busyUntil > state.minute) {
    return addLog(
      state,
      `${member?.name ?? "Team member"} is not available for delegation.`,
      "bad",
    );
  }
  const duration = adjustedDelegationDuration(state, task, memberId);
  const appropriate = isDelegationAppropriate(task, memberId);
  const consequence = appropriate
    ? { reputation: 1, score: 25, pagerBacklog: -1 }
    : {
        patientSafety: -7,
        reputation: -3,
        dangerousDelays:
          task.trueUrgency === "critical" || task.trueUrgency === "high"
            ? 1
            : 0,
      };
  let next = applyConsequence(state, consequence);
  next = {
    ...next,
    team: next.team.map((item) =>
      item.id === memberId
        ? {
            ...item,
            busyUntil: next.minute + duration,
            assignment: { message: task.message, success: appropriate },
            trust: clamp(
              item.trust + (appropriate ? (item.id === "fy1" ? 6 : 4) : -8),
            ),
            fatigue: clamp(
              item.fatigue + Math.ceil(duration / 6) + (appropriate ? 0 : 6),
            ),
            recentDelegations: item.recentDelegations + 1,
          }
        : item,
    ),
    completedTaskIds: [...new Set([...next.completedTaskIds, task.templateId])],
    hospitalPressure: clamp(
      next.hospitalPressure +
        (appropriate
          ? -Math.max(3, Math.floor(pressureReliefForTask(task) / 2))
          : 5),
    ),
  };
  if (appropriate || !["critical", "high"].includes(task.trueUrgency)) {
    next = removeTask(next, task);
    if (appropriate) {
      next = maybeAwardResource(next, task);
      if (
        task.templateId.endsWith("_stable") &&
        task.templateId.startsWith("night_")
      )
        next = { ...next, closedLoop: true };
    }
    next = resolveBirdTaskStatus(
      next,
      task,
      appropriate ? "contained" : "loose",
    );
  } else {
    next = {
      ...next,
      activeTasks: next.activeTasks.map((item) =>
        item.id === task.id
          ? {
              ...item,
              status: item.penaltyApplied ? "deteriorated" : "new",
              deferred: false,
              lastUpdatedAt: next.minute,
              dueAt: Math.max(next.minute + 4, item.dueAt - 10),
            }
          : item,
      ),
    };
    next = resolveBirdTaskStatus(next, task, "loose");
  }
  next = alterWardAcuity(
    next,
    task.locationId,
    appropriate ? -4 : 5,
    appropriate ? -5 : 7,
  );
  next = alterWardMomentum(
    next,
    task.locationId,
    appropriate ? -3 : 7,
    appropriate ? [] : momentumTagsForTask(task),
    appropriate ? ["systemBlocked"] : [],
  );
  next = remember(next, {
    delegatedJobs: [`${task.message} -> ${member.name}`],
    unresolvedRisks: appropriate ? [] : [task.message],
  });
  return addLog(
    next,
    appropriate
      ? `Delegated to ${member.name} for ${duration}m: ${task.message}`
      : `Poor delegation to ${member.name}: ${task.message}`,
    appropriate ? "good" : "bad",
  );
}

function hashText(value: string): number {
  return value
    .split("")
    .reduce((sum, char) => (sum * 31 + char.charCodeAt(0)) >>> 0, 2166136261);
}

function shuffleChoices(
  choices: EncounterChoice[],
  seed: number,
): EncounterChoice[] {
  const result = [...choices];
  let currentSeed = seed;
  for (let i = result.length - 1; i > 0; i -= 1) {
    const [roll, nextSeed] = nextRandom(currentSeed);
    currentSeed = nextSeed;
    const j = Math.floor(roll * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

export function firstEncounterStepId(encounterId: string) {
  return encounters.find((e) => e.id === encounterId)?.steps?.[0]?.id;
}
export function currentEncounterStep(encounter?: Encounter, stepId?: string) {
  if (!encounter?.steps?.length) return undefined;
  return (
    encounter.steps.find((step) => step.id === stepId) ?? encounter.steps[0]
  );
}

export const activeEncounterView = currentEncounterStep;

export function orderedEncounterChoices(
  state: GameState,
  encounter: Encounter,
): EncounterChoice[] {
  const step = activeEncounterView(encounter, state.activeEncounterStepId);
  const baseChoices = step?.choices ?? encounter.choices;
  const choices =
    encounter.id === "consultant_grilling"
      ? baseChoices.map((choice) => {
          const memoryScore = handoverMemoryScore(state);
          let modified = choice;
          if (choice.id === "best" && memoryScore >= 65) {
            modified = {
              ...modified,
              label: "Start with the sickest patients and your flagged jobs",
              consequence: {
                ...modified.consequence,
                handoverQuality:
                  (modified.consequence.handoverQuality ?? 0) + 6,
                reputation: (modified.consequence.reputation ?? 0) + 3,
                score: (modified.consequence.score ?? 0) + 80,
              },
            };
          }
          if (choice.id === "unsafe" && memoryScore < 45) {
            modified = {
              ...modified,
              label: "Report the overnight emergencies only",
              consequence: {
                ...modified.consequence,
                handoverQuality:
                  (modified.consequence.handoverQuality ?? 0) - 6,
                reputation: (modified.consequence.reputation ?? 0) - 3,
                score: (modified.consequence.score ?? 0) - 80,
              },
            };
          }
          if (state.birdStatus === "contained" && choice.id === "best") {
            modified = {
              ...modified,
              consequence: {
                ...modified.consequence,
                score: (modified.consequence.score ?? 0) + 30,
              },
            };
          }
          if (state.birdStatus === "loose" && choice.id === "unsafe") {
            modified = {
              ...modified,
              consequence: {
                ...modified.consequence,
                reputation: (modified.consequence.reputation ?? 0) - 3,
                score: (modified.consequence.score ?? 0) - 20,
              },
            };
          }
          return modified;
        })
      : baseChoices;
  return shuffleChoices(
    choices,
    (state.encounterSeed ?? state.rngSeed) ^
      hashText(`${encounter.id}:${step?.id ?? "base"}`),
  );
}

export function chooseEncounterOption(
  state: GameState,
  choiceId: string,
): GameState {
  const encounter = currentEncounter(state);
  if (pendingEmergency(state) || (state.referral && !state.referral.outcome))
    return state;
  const choices = encounter
    ? orderedEncounterChoices(state, encounter)
    : undefined;
  const choice = choices?.find((item) => item.id === choiceId);
  if (!encounter || !choice || state.ended) {
    // A missing encounter/choice is a programming error, not a player action.
    // Warn (so it surfaces in dev/tests) but return state unchanged rather than
    // crashing the run.
    if (!state.ended && (!encounter || !choice)) {
      console.warn(
        `chooseEncounterOption: no choice "${choiceId}" for encounter "${state.activeEncounterId}" at step "${state.activeEncounterStepId}"`,
      );
    }
    return state;
  }
  let next = applyConsequence(state, choice.consequence);
  const elapsed = choice.consequence.time ?? 0;
  if (elapsed > 0) next = runShiftDirector(next, elapsed);
  if (choice.unlockItem && !next.items.includes(choice.unlockItem))
    next = { ...next, items: [...next.items, choice.unlockItem] };
  if (choice.nextStepId) {
    next = refreshOversightAt(
      next,
      encounter.locationId,
      choice.unsafe ? 1 : 4,
    );
    next = alterWardAcuity(
      next,
      encounter.locationId,
      choice.unsafe ? 5 : -4,
      choice.unsafe ? 7 : -5,
    );
    return addLog(
      {
        ...syncLegacyPagerIds(next),
        activeEncounterStepId: choice.nextStepId,
        caseSupport: helpOnWay(next.caseSupport) ? next.caseSupport : undefined,
      },
      choice.feedback,
      choice.unsafe ? "bad" : "neutral",
    );
  }
  const shortCall = encounter.id.startsWith("call:")
    ? state.attendedTask
    : undefined;
  if (state.attendedTask) next = recordClosure(next, state.attendedTask);
  const solved = choice.id === "best";
  next = {
    ...next,
    activeEncounterId: undefined,
    encounterSeed: undefined,
    attendedTask: undefined,
    caseSupport: undefined,
    emergenciesHandled:
      next.emergenciesHandled +
      (state.attendedTask?.emergency &&
      solved &&
      !choice.consequence.emergenciesHandled
        ? 1
        : 0),
    referral: undefined,
    activeEncounterStepId: undefined,
    handoverGrillingDone:
      encounter.id === "consultant_grilling" ? true : next.handoverGrillingDone,
    completedEncounterIds: [
      ...new Set([...next.completedEncounterIds, encounter.id]),
    ],
    resolvedPagerIds: [...next.resolvedPagerIds, `encounter:${encounter.id}`],
    hospitalPressure: clamp(
      next.hospitalPressure +
        (shortCall
          ? solved
            ? -pressureReliefForTask(shortCall)
            : choice.unsafe
              ? 5
              : 1
          : pressureDeltaForEncounterChoice(choice)),
    ),
  };
  next = refreshOversightAt(next, encounter.locationId, choice.unsafe ? 1 : 6);
  next = alterWardAcuity(
    next,
    encounter.locationId,
    choice.unsafe ? 8 : -12,
    choice.unsafe ? 12 : -16,
  );
  next = alterWardMomentum(
    next,
    encounter.locationId,
    choice.unsafe ? 9 : -7,
    choice.unsafe ? ["fragile"] : [],
    choice.unsafe ? [] : ["quietlyUnsafe"],
  );
  if (shortCall) {
    next = resolveBirdTaskStatus(
      next,
      shortCall,
      solved ? "contained" : "loose",
    );
    if (solved) {
      next = maybeAwardResource(next, shortCall);
      if (shortCall.templateId.startsWith("night_"))
        next = { ...next, closedLoop: true };
    }
  } else next = resolveBirdEncounterStatus(next, encounter, choice);
  if (!shortCall && !choice.unsafe && choice.id === "best")
    next = maybeAwardEncounterResource(next, encounter);
  next = remember(
    next,
    choice.unsafe
      ? {
          unresolvedRisks: [encounter.title],
          wardHotSpots: [encounter.locationId],
        }
      : { resolvedEncounters: [encounter.title] },
  );
  next = resumeInterrupted(next);
  next = addLog(
    syncLegacyPagerIds(next),
    choice.feedback,
    choice.unsafe ? "bad" : choice.id === "best" ? "good" : "neutral",
  );
  if (
    state.site &&
    encounter.id === "night_" + state.site &&
    next.minute < SHIFT_LENGTH &&
    !next.ended
  ) {
    next = {
      ...next,
      followUp: {
        site: state.site,
        due: next.minute + (choice.unsafe ? 12 : 30),
        outcome: choice.unsafe ? "urgent" : "stable",
      },
    };
  }
  if (encounter.id === "consultant_grilling") {
    return {
      ...next,
      minute: SHIFT_LENGTH,
      ended: true,
      endingReason:
        "Morning handover survived, including consultant grilling. " +
        (choice.unsafe || handoverMemoryScore(state) < 45
          ? "The day team is reconstructing the night from sticky notes."
          : next.closedLoop && handoverMemoryScore(state) >= 65
            ? "The ward rings to say thanks. For once, everyone knows who owns the plan."
            : (next.teamReturns ?? 0) >= 3
              ? "The whole team makes breakfast together."
              : "The day registrar takes the bleep. You can still hear it."),
    };
  }
  return checkEnding(next);
}

export function takeBreak(state: GameState): GameState {
  if (pendingEmergency(state)) return state;
  if (state.locationId !== "mess" || state.ended) return state;
  const caffeineHit = state.items.includes("Coffee") ? 12 : 0;
  let next = applyConsequence(state, {
    time: 9,
    stamina: 16,
    focus: 10,
    caffeine: caffeineHit,
    breaksTaken: 1,
    score: state.activeTasks.length ? -10 : 20,
  });
  next = {
    ...next,
    oversight: clamp(next.oversight - (state.activeTasks.length ? 8 : 4)),
    hospitalPressure: clamp(
      next.hospitalPressure - (state.activeTasks.length ? 0 : 8),
    ),
  };
  next = runShiftDirector(
    next,
    9 + Math.min(8, state.activeTasks.length * 2 + state.breaksTaken),
  );
  const warning = state.activeTasks.length
    ? "Hospital pressure rises while you rest; the bleep finds you anyway."
    : "You take nine protected-ish minutes in the mess.";
  return addLog(next, warning, state.activeTasks.length ? "bad" : "good");
}

export function brewCoffee(state: GameState): GameState {
  if (pendingEmergency(state)) return state;
  if (state.ended || state.locationId !== "mess") return state;
  let next = applyConsequence(state, {
    time: 3,
    caffeine: 16,
    focus: 5,
    stamina: 2,
    score: state.activeTasks.length ? 0 : 5,
  });
  next = runShiftDirector(
    {
      ...next,
      hospitalPressure: clamp(
        next.hospitalPressure + (state.activeTasks.length ? 2 : 0),
      ),
    },
    3,
  );
  return addLog(
    syncLegacyPagerIds(next),
    state.activeTasks.length
      ? "Coffee made. The ward is still waiting."
      : "You make a coffee.",
    "good",
  );
}

export function findSnack(state: GameState): GameState {
  if (pendingEmergency(state)) return state;
  if (
    state.ended ||
    !["mess", "corridor", "lifts", "pharmacy"].includes(state.locationId)
  )
    return state;
  const pharmacyBonus = state.locationId === "pharmacy" ? 3 : 0;
  let next = applyConsequence(state, {
    time: 4,
    stamina: 12 + pharmacyBonus,
    focus: 3,
    caffeine: 2,
    score: state.activeTasks.length ? 0 : 5,
  });
  next = runShiftDirector(
    {
      ...next,
      hospitalPressure: clamp(
        next.hospitalPressure + (state.activeTasks.length ? 1 : -1),
      ),
    },
    4,
  );
  const source =
    state.locationId === "pharmacy"
      ? "Pharmacy give you a couple of biscuits."
      : state.locationId === "mess"
        ? "There’s half a packet of digestives in the mess."
        : "You get a packet of crisps from the machine.";
  return addLog(syncLegacyPagerIds(next), source, "good");
}

function changeResourceCharges(
  resources: ResourceItem[],
  resourceId: ResourceItemId,
  delta: number,
): ResourceItem[] {
  return resources.map((resource) =>
    resource.id === resourceId
      ? { ...resource, charges: Math.max(0, resource.charges + delta) }
      : resource,
  );
}

function maybeAwardResource(state: GameState, task: ActiveTask): GameState {
  const award: ResourceItemId | undefined =
    task.source === "system" && task.locationId === "pharmacy"
      ? "snack"
      : task.locationId === "radiology"
        ? "radiology_persuasion"
        : task.category === "routine" && task.trueUrgency === "medium"
          ? "cannula_kit"
          : task.category === "absurd"
            ? "coffee"
            : undefined;
  if (!award) return state;
  return {
    ...state,
    resources: changeResourceCharges(state.resources, award, 1),
  };
}

function maybeAwardEncounterResource(
  state: GameState,
  encounter: Encounter,
): GameState {
  const award: ResourceItemId | undefined =
    encounter.locationId === "radiology"
      ? "radiology_persuasion"
      : ["copd_hypercapnia", "dka", "aki_hyperkalaemia"].includes(encounter.id)
        ? "abg_kit"
        : undefined;
  if (!award) return state;
  return {
    ...state,
    resources: changeResourceCharges(state.resources, award, 1),
  };
}

export const resourceEffects: Record<ResourceItemId, Consequence> = {
  coffee: { time: 2, caffeine: 18, focus: 6, score: 5 },
  snack: { time: 3, stamina: 14, focus: 4, score: 5 },
  guideline_app: { time: 2, focus: 5, clinicalConfidence: 7, score: 10 },
  abg_kit: { time: 1, focus: 3, patientSafety: 4, clinicalConfidence: 3 },
  cannula_kit: { time: 1, stamina: 3, patientSafety: 4, reputation: 2 },
  consultant_advice: {
    time: 4,
    patientSafety: 5,
    reputation: 4,
    clinicalConfidence: 5,
    consultantEscalations: 1,
  },
  radiology_persuasion: {
    time: 2,
    reputation: 3,
    patientSafety: 3,
    score: 15,
  },
};

export function consumeResource(
  state: GameState,
  resourceId: ResourceItemId,
): GameState {
  if (pendingEmergency(state)) return state;
  const resource = state.resources.find((item) => item.id === resourceId);
  if (!resource || resource.charges <= 0 || state.ended)
    return addLog(
      state,
      `${resource?.label ?? "Resource"} is not available.`,
      "bad",
    );
  if (resource.usableWhen === "encounter" && !state.activeEncounterId)
    return addLog(
      state,
      `${resource.label} is only useful while a patient is in front of you.`,
      "neutral",
    );
  if (resource.usableWhen === "task" && state.activeTasks.length === 0)
    return addLog(
      state,
      `${resource.label} needs a live task to make a difference.`,
      "neutral",
    );

  const effects = resourceEffects;
  let next = applyConsequence(state, effects[resourceId]);
  next = {
    ...next,
    resources: changeResourceCharges(next.resources, resourceId, -1),
  };
  if ((effects[resourceId].time ?? 0) > 0)
    next = runShiftDirector(next, effects[resourceId].time ?? 0);
  return addLog(
    syncLegacyPagerIds(next),
    `Used resource: ${resource.label}.`,
    "good",
  );
}

export function checkEnding(state: GameState): GameState {
  if (state.ended) return state;
  if (
    state.minute >= SHIFT_LENGTH &&
    !state.handoverGrillingDone &&
    !state.activeEncounterId
  ) {
    return addLog(
      {
        ...state,
        minute: SHIFT_LENGTH,
        activeEncounterId: "consultant_grilling",
        activeEncounterStepId: firstEncounterStepId("consultant_grilling"),
        encounterSeed: state.rngSeed,
        locationId: "mau",
      },
      "Surprise final task: consultant grilling at handover.",
      "bad",
    );
  }
  if (state.minute >= SHIFT_LENGTH && state.activeEncounterId)
    return { ...state, minute: SHIFT_LENGTH };
  if (state.minute >= SHIFT_LENGTH)
    return {
      ...state,
      minute: SHIFT_LENGTH,
      ended: true,
      endingReason: "Morning handover reached.",
    };
  if (state.patientSafety <= 0)
    return {
      ...state,
      ended: true,
      endingReason: "Patient safety collapsed before handover.",
    };
  if (state.stamina <= 0 || state.focus <= 0)
    return {
      ...state,
      ended: true,
      endingReason: "Registrar collapse: fatigue and cognitive load won.",
    };
  if (state.oversight <= 0 && state.hospitalPressure > 80)
    return {
      ...state,
      ended: true,
      endingReason: "Oversight collapsed: the hospital ran away from you.",
    };
  if (
    state.hospitalPressure >= 100 &&
    state.activeTasks.some((task) =>
      ["critical", "high"].includes(task.trueUrgency),
    )
  )
    return {
      ...state,
      ended: true,
      endingReason: "Hospital pressure overwhelmed the night team.",
    };
  return state;
}

export function rankPoints(state: GameState) {
  return (
    state.clinicalConfidence +
    state.score +
    state.patientSafety * 6 +
    state.reputation * 3 +
    handoverMemoryScore(state) * 3 +
    state.oversight * 2 -
    state.dangerousDelays * 90 -
    state.datix * 60 -
    state.hospitalPressure * 2
  );
}
export function endingRank(state: GameState): string {
  const total = rankPoints(state);
  if (total >= 1000) return "Consultant Material";
  if (total >= 760) return "Safe Pair of Hands";
  if (total >= 540) return "Functioning Human";
  if (total >= 340) return "Med Reg By Technicality";
  if (total >= 150) return "Datix Magnet";
  return "Please Attend Debrief";
}
