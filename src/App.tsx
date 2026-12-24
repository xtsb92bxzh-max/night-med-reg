import { Phone, Reply, type PhoneMenu } from "./Phone";
import { ReferralPanel } from "./ReferralPanel";
import { referToSurgeons, playReferral } from "./referral";
import { ShiftDesk } from "./ShiftDesk";
import { changes, collect, earnedBadges } from "./feedback";
import { sites, colleagues, type Site, type Difficulty } from "./nights";
import {
  createContext,
  useContext,
  useCallback,
  useEffect,
  useState,
} from "react";
import { locations, SHIFT_LENGTH } from "./content";
import {
  attendCost,
  pendingEmergency,
  recallTask,
  helpOnWay,
  acceptTreat,
  activeEncounterView,
  brewCoffee,
  chooseEncounterOption,
  clarifyTask,
  clarifyCost,
  visibleRisk,
  type BleepOrder,
  adjustedDelegationDuration,
  delegatePager,
  dismissDatixAlert,
  dismissTreat,
  endingRank,
  findSnack,
  formatClock,
  handoverDebrief,
  handoverMemoryScore,
  ignorePager,
  startNight,
  resourceEffects,
  encounterMarked,
  rankPoints,
  currentEncounter,
  isTeamMemberAvailable,
  liveTasks,
  markEncounterForHandover,
  markTaskForHandover,
  moveTo,
  orderedEncounterChoices,
  randomRunSeed,
  respondToPager,
  takeBreak,
  consumeResource,
} from "./game";
import type {
  ActiveTask,
  Consequence,
  GameState,
  Location,
  LocationId,
  ResourceItemId,
  TeamMemberId,
} from "./types";
import { clearGame, loadGame, saveGame } from "./persistence";

const statRows: [string, keyof GameState][] = [
  ["Stamina", "stamina"],
  ["Focus", "focus"],
  ["Reputation", "reputation"],
  ["Safety", "patientSafety"],
  ["Confidence", "clinicalConfidence"],
  ["Caffeine", "caffeine"],
];

function formatDuration(minutes: number): string {
  const safeMinutes = Math.max(0, minutes);
  const hours = Math.floor(safeMinutes / 60);
  const mins = safeMinutes % 60;
  if (hours === 0) return `${mins}m`;
  return `${hours}h ${mins.toString().padStart(2, "0")}m`;
}

function DeltaList({ consequence }: { consequence: Consequence }) {
  const entries = Object.entries(consequence).filter(
    ([, value]) => value !== 0 && value !== undefined,
  );
  if (!entries.length) return null;
  return (
    <div className="deltas" aria-label="Consequences">
      {entries.map(([key, value]) => (
        <span
          key={key}
          className={
            key === "time"
              ? "duration"
              : (["datix", "dangerousDelays", "pagerBacklog"].includes(key)
                    ? -1
                    : 1) *
                    Number(value) >=
                  0
                ? "positive"
                : "negative"
          }
        >
          {key === "time"
            ? value + "m"
            : key.replace(/([A-Z])/g, " $1") +
              " " +
              (Number(value) > 0 ? "+" : "") +
              value}
        </span>
      ))}
    </div>
  );
}

type CutawayRoom = {
  floor: number;
  col: number;
  span: number;
  label: string;
  group: "acute" | "ward" | "critical" | "flow" | "support" | "core";
};

const cutawayRooms: Record<LocationId, CutawayRoom> = {
  ccu: { floor: 6, col: 1, span: 4, label: "CCU", group: "critical" },
  hdu: { floor: 6, col: 5, span: 4, label: "HDU", group: "critical" },
  renal_hdu: {
    floor: 6,
    col: 9,
    span: 4,
    label: "Renal HDU",
    group: "critical",
  },
  mess: { floor: 5, col: 2, span: 3, label: "Doctors' Mess", group: "support" },
  estates: { floor: 5, col: 7, span: 4, label: "Estates", group: "support" },
  respiratory: { floor: 4, col: 1, span: 3, label: "Resp", group: "ward" },
  cardiology: { floor: 4, col: 4, span: 3, label: "Cardio", group: "ward" },
  elderly: { floor: 4, col: 7, span: 3, label: "COTE", group: "ward" },
  surgical: { floor: 4, col: 10, span: 3, label: "Surg", group: "ward" },
  icu: { floor: 3, col: 1, span: 4, label: "ICU", group: "critical" },
  radiology: {
    floor: 3,
    col: 8,
    span: 4,
    label: "Radiology / CT",
    group: "critical",
  },
  mau: { floor: 2, col: 1, span: 6, label: "MAU", group: "flow" },
  pharmacy: { floor: 2, col: 9, span: 3, label: "Pharmacy", group: "support" },
  ed_resus: { floor: 1, col: 1, span: 4, label: "ED Resus", group: "acute" },
  corridor: {
    floor: 1,
    col: 5,
    span: 4,
    label: "Main Corridor",
    group: "core",
  },
  lifts: { floor: 1, col: 9, span: 3, label: "Lift Lobby", group: "core" },
};

function StatsPanel({
  state,
  onRestart,
}: {
  state: GameState;
  onRestart: () => void;
}) {
  return (
    <section className="compact-status" aria-labelledby="stats-title">
      <div className="brand-block">
        <h1 id="stats-title">Night Med Reg</h1>
        <span>Game only, not clinical guidance</span>
      </div>
      <div className="clock compact-clock">
        <strong>{formatClock(state.minute)}</strong>
        <span>{formatDuration(SHIFT_LENGTH - state.minute)} to 09:00</span>
      </div>
      <div className="compact-meters">
        {statRows.map(([label, key]) => {
          const value = Number(state[key]);
          return (
            <div className="meter-row compact" key={label}>
              <span>{label}</span>
              <div
                className="meter"
                role="meter"
                aria-label={`${label} ${value}`}
                aria-valuenow={value}
                aria-valuemin={0}
                aria-valuemax={100}
              >
                <b style={{ width: `${value}%` }} />
              </div>
              <strong>{value}</strong>
            </div>
          );
        })}
      </div>
      <div className="compact-scores">
        <span>
          Score <strong>{state.score}</strong>
        </span>
        <span>
          Backlog <strong>{state.pagerBacklog}</strong>
        </span>
        <span>
          Safety <strong>{state.patientSafety}</strong>
        </span>
        <span>
          Pressure <strong>{state.hospitalPressure}</strong>
        </span>
        <span>
          Oversight <strong>{state.oversight}</strong>
        </span>
        <span>
          Bird <strong>{state.birdStatus}</strong>
        </span>
        <button className="ghost" onClick={onRestart}>
          Restart
        </button>
      </div>
    </section>
  );
}

function locationTaskSummary(state: GameState, locationId: LocationId) {
  const tasks = liveTasks(state).filter(
    (task) => task.locationId === locationId,
  );
  return {
    total: tasks.length,
    urgent: tasks.some((task) =>
      ["critical", "high"].includes(visibleRisk(task)),
    ),
    deteriorated: tasks.some((task) => task.status === "deteriorated"),
  };
}

function LocationStatusBadges({
  state,
  location,
}: {
  state: GameState;
  location: Location;
}) {
  const taskSummary = locationTaskSummary(state, location.id);
  const staleMinutes = Math.max(
    0,
    state.minute - state.locationLastVisited[location.id],
  );
  const highAcuity = state.wardAcuity[location.id].level > 60;
  return (
    <span className="node-badges" aria-hidden="true">
      {taskSummary.total > 0 && (
        <b
          className={
            taskSummary.urgent || taskSummary.deteriorated
              ? "task-badge urgent"
              : "task-badge"
          }
        >
          {taskSummary.total}
        </b>
      )}
      {highAcuity && <b className="heat-badge">!</b>}
      {staleMinutes > 28 && <b className="stale-badge">?</b>}
    </span>
  );
}

function CutawayRoomButton({
  state,
  location,
  lockedByEncounter,
  isAnimating,
  animatingTo,
  onTravel,
}: {
  state: GameState;
  location: Location;
  lockedByEncounter: boolean;
  isAnimating: boolean;
  animatingTo?: LocationId;
  onTravel: (locationId: LocationId) => void;
}) {
  const here = locations.find((item) => item.id === state.locationId)!;
  const available = here.links.includes(location.id);
  const current = location.id === here.id;
  const movingHere = animatingTo === location.id;
  const taskSummary = locationTaskSummary(state, location.id);
  const stale = state.minute - state.locationLastVisited[location.id] > 28;
  const hotAcuity = state.wardAcuity[location.id].level > 60;
  const room = cutawayRooms[location.id];
  const className = [
    "cutaway-room",
    room.group,
    current ? "current" : "",
    movingHere ? "moving-here" : "",
    available ? "available" : "locked",
    taskSummary.urgent || taskSummary.deteriorated ? "urgent" : "",
    stale ? "stale" : "",
    hotAcuity ? "hot" : "",
  ]
    .filter(Boolean)
    .join(" ");
  return (
    <button
      className={className}
      style={{ gridColumn: `${room.col} / span ${room.span}` }}
      disabled={
        !available || current || state.ended || lockedByEncounter || isAnimating
      }
      onClick={() => onTravel(location.id)}
      title={`${location.name}: ${location.quirk}`}
      aria-label={`${location.name}${current ? ", current location" : ""}${taskSummary.total ? `, ${taskSummary.total} live task${taskSummary.total === 1 ? "" : "s"}` : ""}`}
    >
      <span>{room.label}</span>
      <small>{location.timeCost}m</small>
      <LocationStatusBadges state={state} location={location} />
      {current && <RegistrarMarker moving={isAnimating} />}
    </button>
  );
}

function RegistrarMarker({ moving = false }: { moving?: boolean }) {
  return (
    <div
      className={moving ? "registrar-marker moving" : "registrar-marker"}
      aria-hidden="true"
    >
      <span className="registrar-dot" />
      <strong>Med Reg</strong>
    </div>
  );
}

function HospitalSchematicMap({
  state,
  lockedByEncounter,
  animatingTo,
  onTravel,
}: {
  state: GameState;
  lockedByEncounter: boolean;
  animatingTo?: LocationId;
  onTravel: (locationId: LocationId) => void;
}) {
  const isAnimating = Boolean(animatingTo);
  const floors = [6, 5, 4, 3, 2, 1];
  return (
    <div className="cutaway-wrap" aria-label="Hospital cutaway map">
      <div className="building-label" aria-hidden="true">
        {state.site
          ? sites[state.site].name
          : "Fictional NHS District General Hospital"}
      </div>
      {floors.map((floor) => (
        <div className="cutaway-floor" key={floor}>
          <div className="floor-label">F{floor}</div>
          <div className="floor-rooms">
            {locations
              .filter((location) => cutawayRooms[location.id].floor === floor)
              .map((location) => (
                <CutawayRoomButton
                  key={location.id}
                  state={state}
                  location={location}
                  lockedByEncounter={lockedByEncounter}
                  isAnimating={isAnimating}
                  animatingTo={animatingTo}
                  onTravel={onTravel}
                />
              ))}
            <div className="lift-core" aria-hidden="true">
              Lift / stairs
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

function MapPanel({
  state,
  setState,
}: {
  state: GameState;
  setState: (state: GameState) => void;
}) {
  const [animatingTo, setAnimatingTo] = useState<LocationId | undefined>();
  const here = locations.find((location) => location.id === state.locationId)!;
  const lockedByEncounter = Boolean(state.activeEncounterId);
  const staleCount = locations.filter(
    (location) => state.minute - state.locationLastVisited[location.id] > 28,
  ).length;
  const handleTravel = (locationId: LocationId) => {
    if (animatingTo || lockedByEncounter || state.ended) return;
    setAnimatingTo(locationId);
    window.setTimeout(() => {
      setState(moveTo(state, locationId));
      setAnimatingTo(undefined);
    }, 420);
  };
  return (
    <section className="panel map-panel" aria-labelledby="map-title">
      <div className="panel-heading">
        <h2 id="map-title">Hospital Map</h2>
        <span className={`risk ${here.risk}`}>
          Ward acuity {state.wardAcuity[here.id].level}/100
        </span>
      </div>
      <div className="map-key">
        Number = open calls · ! high acuity · ? overdue visit · Blue outline =
        reachable
      </div>
      <HospitalSchematicMap
        state={state}
        lockedByEncounter={lockedByEncounter}
        animatingTo={animatingTo}
        onTravel={handleTravel}
      />
      <div className="location-card">
        <h3>{here.name}</h3>
        <p>{here.flavour}</p>
      </div>
      {!lockedByEncounter &&
        liveTasks(state)
          .filter((t) => t.locationId === here.id && t.source !== "treat")
          .map((t) => (
            <button
              className="local-job"
              key={t.id}
              onClick={() => setState(respondToPager(state, t.id))}
            >
              <b>Attend here · {attendCost(state, t)}m + review</b> {t.message}
            </button>
          ))}
      {(() => {
        const treat = state.activeTasks.find(
          (t) => t.source === "treat" && t.locationId === state.locationId,
        );
        return treat ? (
          <div className="treat-offer">
            <strong>{treat.message}</strong>
            <p>{treat.sender}</p>
            <DeltaList consequence={treat.handledWell} />
            <div className="treat-offer-actions">
              <button
                className="primary"
                onClick={() => setState(acceptTreat(state, treat.id))}
              >
                Accept
              </button>
              <button
                className="ghost"
                onClick={() => setState(dismissTreat(state, treat.id))}
              >
                Decline
              </button>
            </div>
          </div>
        ) : null;
      })()}
      {staleCount > 0 && (
        <p className="oversight-warning">
          Oversight fading: {staleCount} area{staleCount === 1 ? "" : "s"} not
          recently reviewed.
        </p>
      )}
      {lockedByEncounter && (
        <p className="map-lock">
          Resolve the active challenge before moving on.
        </p>
      )}
      {state.locationId === "mess" && state.activeTasks.length > 0 && (
        <p className="map-lock">
          Hospital pressure will rise if you rest with unresolved live tasks.
        </p>
      )}
      {state.locationId === "mess" && staleCount > 0 && (
        <p className="oversight-warning">
          A mess break will cost oversight while other areas go unseen.
        </p>
      )}
      {state.locationId === "mess" && (
        <div className="recovery-actions">
          <button
            className="primary wide"
            disabled={state.ended}
            onClick={() => setState(takeBreak(state))}
          >
            Break · 9m (+16 stamina, +10 focus)
          </button>
          <button
            disabled={state.ended}
            onClick={() => setState(brewCoffee(state))}
            title="+caffeine and focus, costs 3m"
          >
            Coffee · 3m (+5 focus)
          </button>
          <button
            disabled={state.ended}
            onClick={() => setState(findSnack(state))}
            title="+stamina and focus, costs 4m"
          >
            Snack · 4m (+12 stamina)
          </button>
        </div>
      )}
      {["corridor", "lifts", "pharmacy"].includes(state.locationId) && (
        <div className="recovery-actions">
          <button
            disabled={state.ended}
            onClick={() => setState(findSnack(state))}
            title="+stamina, small focus boost, costs 4m"
          >
            Snack · 4m (+{state.locationId === "pharmacy" ? 15 : 12} stamina)
          </button>
        </div>
      )}
    </section>
  );
}

function taskClass(task: ActiveTask): string {
  return [
    "pager",
    visibleRisk(task),
    task.source === "treat" ? "treat" : "",
    task.regSense ? "reg-sense-task" : "",
    task.status === "deteriorated" ? "deteriorated" : "",
    task.markedForHandover ? "handover-marked" : "",
  ]
    .filter(Boolean)
    .join(" ");
}

const delegateOrder: TeamMemberId[] = [
  "fy1",
  "trusted_fy2",
  "locum_no_login",
  "bed_manager",
];

function DelegationControls({
  state,
  task,
  setState,
  expanded,
  onToggle,
}: {
  state: GameState;
  task: ActiveTask;
  setState: (state: GameState) => void;
  expanded: boolean;
  onToggle: () => void;
}) {
  return (
    <>
      <button
        className="ghost"
        onClick={onToggle}
        aria-expanded={expanded}
        title="Ask a team member to handle this bleep. Good fits clear the task; risky fits can create harm or delay."
      >
        {expanded ? "Close delegation" : "Delegate"}
      </button>
      {expanded && (
        <div className="delegate-grid" aria-label={`Delegate ${task.message}`}>
          {delegateOrder.map((memberId) => {
            const member = state.team.find((item) => item.id === memberId)!;
            const available = isTeamMemberAvailable(state, memberId);

            const duration = adjustedDelegationDuration(state, task, memberId);
            return (
              <button
                key={memberId}
                disabled={!available}
                title={member.role}
                onClick={() =>
                  setState(delegatePager(state, task.id, memberId))
                }
              >
                {colleagues[member.id].name} · {member.name}
                <small>
                  {available
                    ? `${duration}m · ${member.strengths[0]}`
                    : `busy ${member.busyUntil - state.minute}m`}
                </small>
              </button>
            );
          })}
        </div>
      )}
    </>
  );
}

const OpenPhone = createContext<(menu: PhoneMenu) => void>(() => {});

type OrderProps = {
  order: BleepOrder;
  setOrder: (order: BleepOrder) => void;
};

function TaskPanel({
  order,
  setOrder,
  state,
  setState,
  limit,
  compact = false,
}: OrderProps & {
  state: GameState;
  setState: (state: GameState) => void;
  limit?: number;
  compact?: boolean;
}) {
  const open = useContext(OpenPhone);
  const promised = state.activeTasks
    .filter((t) => t.reviewAt != null)
    .sort((a, b) => a.reviewAt! - b.reviewAt!);
  const tasks = liveTasks(state, order);
  const visibleTasks =
    typeof limit === "number" ? tasks.slice(0, limit) : tasks;
  const regSenseTasks = tasks.filter((task) => task.regSense);
  const [expandedDelegateTaskId, setExpandedDelegateTaskId] = useState<
    string | undefined
  >();
  return (
    <section
      className={
        compact ? "panel pager-panel compact-panel" : "panel pager-panel"
      }
      aria-labelledby={compact ? "priority-title" : "pager-title"}
    >
      <div className="panel-heading">
        <h2 id={compact ? "priority-title" : "pager-title"}>
          {compact ? "Priority Bleeps" : "Bleep Stack"}
        </h2>
        <span>
          {tasks.length} active
          {limit && tasks.length > visibleTasks.length
            ? ` · top ${visibleTasks.length}`
            : ""}
        </span>
      </div>
      <div className="bleep-order" role="group" aria-label="Sort bleeps">
        <button
          aria-pressed={order === "priority"}
          onClick={() => setOrder("priority")}
        >
          By risk
        </button>
        <button
          aria-pressed={order === "deadline"}
          onClick={() => setOrder("deadline")}
        >
          Due soonest
        </button>
      </div>
      <p className="kbd-hint muted">
        Keys (top bleep): A attend · C clarify · E escalate · H handover · D
        defer · X ignore. In an encounter, press 1–5 to choose.
      </p>
      {regSenseTasks.length > 0 && !compact && (
        <div className="reg-sense-strip">
          <strong>Reg Sense</strong>
          <span>
            {regSenseTasks.length} vague concern
            {regSenseTasks.length === 1 ? "" : "s"} worth a look before they
            become bleeps.
          </span>
        </div>
      )}
      {promised.length > 0 && (
        <div className="promised">
          <b>Promised reviews</b>
          {promised.map((t) => (
            <button
              key={t.id}
              onClick={() => setState(recallTask(state, t.id))}
            >
              <b>{formatClock(t.reviewAt!)} · Bring back</b> {t.message}
            </button>
          ))}
        </div>
      )}
      <div className="pager-list">
        {tasks.length === 0 && <p className="muted">No bleeps waiting.</p>}
        {visibleTasks.map((task) =>
          task.source === "treat" ? (
            <article
              className={
                compact ? `${taskClass(task)} compact` : taskClass(task)
              }
              key={task.id}
            >
              <div>
                <strong>{task.message}</strong>
                {!compact && <p className="muted">{task.sender}</p>}
                <DeltaList consequence={task.handledWell} />
              </div>
              <div className="pager-actions">
                <button
                  className="primary"
                  onClick={() => setState(acceptTreat(state, task.id))}
                >
                  Accept
                </button>
                <button
                  className="ghost"
                  onClick={() => setState(dismissTreat(state, task.id))}
                >
                  Decline
                </button>
              </div>
            </article>
          ) : (
            <article
              className={
                compact ? `${taskClass(task)} compact` : taskClass(task)
              }
              key={task.id}
            >
              <div>
                <strong>{task.message}</strong>
                <div className="bleep-summary">
                  <span className="risk-label">
                    {visibleRisk(task) === "unknown"
                      ? "Risk unknown"
                      : `Risk: ${visibleRisk(task)}`}
                  </span>
                  <span>
                    {
                      locations.find(
                        (location) => location.id === task.locationId,
                      )?.name
                    }
                  </span>
                  <span
                    className={
                      !["low", "nonsense"].includes(visibleRisk(task)) &&
                      task.dueAt - state.minute <= 10
                        ? "due-soon"
                        : ""
                    }
                  >
                    {task.status === "deteriorated"
                      ? "Datix risk logged"
                      : ["low", "nonsense"].includes(visibleRisk(task))
                        ? "No automatic penalty"
                        : `${Math.max(0, task.dueAt - state.minute)}m ${task.intelLevel === 0 ? "to check" : "to deterioration"}`}
                  </span>
                </div>
                {(!compact || task.intelLevel === 0) && (
                  <p>
                    {task.sender} · {task.claimedUrgency}
                  </p>
                )}
                <small>
                  {task.status.replace("_", " ")} · intel {task.intelLevel}/2
                  {task.markedForHandover ? " · handover" : ""} · received{" "}
                  {state.minute - task.createdAt}m ago
                  {!compact && ` · ${task.source.replace("_", " ")}`}
                </small>
                <div className="action-cost">
                  {state.activeEncounterId
                    ? "Finish the current case to attend"
                    : `Attend · ${attendCost(state, task)}m${task.locationId === state.locationId ? " here" : " travel"} + review`}{" "}
                  · Escalate 2–4m · Defer 1m
                </div>
                {task.promisedAt != null && (
                  <p className="phone-reply">
                    {task.overdue
                      ? "“You said " +
                        formatClock(task.promisedAt) +
                        ". We’re still waiting.”"
                      : "Review promised for " + formatClock(task.promisedAt)}
                  </p>
                )}
                <Reply support={task.support} ward={task.locationId} />
                {task.clarifiedAt != null && (
                  <p className="bleep-update">
                    {task.intelLevel === 2
                      ? task.revealAtIntel2
                      : task.revealAtIntel1}
                  </p>
                )}
              </div>
              <div className="pager-actions">
                <button
                  disabled={!!state.activeEncounterId}
                  title={
                    state.activeEncounterId
                      ? "Finish the current encounter first"
                      : "Travel directly and take ownership"
                  }
                  onClick={() => setState(respondToPager(state, task.id))}
                >
                  Attend
                </button>
                <button
                  onClick={() => setState(clarifyTask(state, task.id))}
                  disabled={task.intelLevel >= 2}
                >
                  {task.intelLevel === 2
                    ? "Clarified"
                    : `Clarify · ${clarifyCost(task)}m`}
                </button>
                <button
                  disabled={helpOnWay(task.support)}
                  onClick={() => open({ kind: "escalate", id: task.id })}
                >
                  {helpOnWay(task.support) ? "Review agreed" : "Escalate"}
                </button>
                <button
                  onClick={() => setState(markTaskForHandover(state, task.id))}
                  disabled={task.markedForHandover}
                  title="Flag this as something the day team should explicitly know about at 09:00"
                >
                  Handover
                </button>
                <button
                  disabled={!!task.penaltyApplied || task.promisedAt != null}
                  onClick={() => open({ kind: "defer", id: task.id })}
                >
                  Defer
                </button>
                <button
                  className="danger"
                  onClick={() => setState(ignorePager(state, task.id))}
                >
                  Ignore
                </button>
                <DelegationControls
                  state={state}
                  task={task}
                  setState={setState}
                  expanded={expandedDelegateTaskId === task.id}
                  onToggle={() =>
                    setExpandedDelegateTaskId(
                      expandedDelegateTaskId === task.id ? undefined : task.id,
                    )
                  }
                />
              </div>
            </article>
          ),
        )}
      </div>
    </section>
  );
}

function EncounterPanel({
  state,
  setState,
}: {
  state: GameState;
  setState: (state: GameState) => void;
}) {
  const open = useContext(OpenPhone);
  const encounter = currentEncounter(state);
  if (!encounter) {
    return (
      <section
        className="panel encounter-panel"
        aria-labelledby="encounter-title"
      >
        <h2 id="encounter-title">Active Encounter</h2>
        <p className="muted">
          No open case. Attend a bleep or visit another ward.
        </p>
      </section>
    );
  }
  if (state.referral && !state.referral.outcome)
    return <ReferralPanel state={state} setState={setState} />;
  const step = activeEncounterView(encounter, state.activeEncounterStepId);
  const display = step ?? encounter;
  const choices = orderedEncounterChoices(state, encounter);
  const times = choices.map((choice) => choice.consequence.time ?? 0);
  const min = Math.min(...times),
    max = Math.max(...times);
  return (
    <section
      className="panel encounter-panel active"
      aria-labelledby="encounter-title"
    >
      <div className="panel-heading">
        <h2 id="encounter-title">{encounter.title}</h2>
        <div className="encounter-actions">
          {encounter.id !== "consultant_grilling" &&
            !state.referral &&
            !state.attendedTask?.emergency && (
              <button
                className="refer-button"
                onClick={() => setState(referToSurgeons(state))}
              >
                Refer to surgeons
              </button>
            )}
          <button
            className="ghost"
            disabled={
              helpOnWay(state.caseSupport) ||
              encounter.id === "consultant_grilling"
            }
            onClick={() => open({ kind: "escalate" })}
          >
            Escalate
          </button>
          <button
            className="ghost"
            disabled={encounterMarked(state, encounter)}
            onClick={() => setState(markEncounterForHandover(state))}
            title="Flag this active patient problem for the morning handover"
          >
            Handover
          </button>
        </div>
      </div>
      {state.attendedTask?.emergency && (
        <p className="case-sender">
          Emergency review{" "}
          {state.interrupted?.length ? "· Previous case paused" : ""}
        </p>
      )}
      <Reply support={state.caseSupport} ward={state.locationId} />
      {state.referral?.outcome && (
        <p className="ref-status">
          Transfer declined ·{" "}
          {state.referral.outcome === "review"
            ? "Surgeon coming to review"
            : "No surgical review arranged"}
        </p>
      )}
      {state.attendedTask && (
        <p className="case-sender">{state.attendedTask.sender}</p>
      )}
      {step?.title && <h3>{step.title}</h3>}
      <p className="vignette">{display.vignette}</p>
      {display.observations && (
        <div className="clinical-grid">
          <div>
            <strong>Observations</strong>
            <p>{display.observations}</p>
          </div>
          <div>
            <strong>Examination</strong>
            <p>{display.examination}</p>
          </div>
          <div>
            <strong>Investigations</strong>
            <p>{display.investigations.join(" · ")}</p>
          </div>
        </div>
      )}
      <p className="decision-time">
        <strong>{display.prompt ?? "What do you do?"}</strong>
        {max > 0 && state.minute < SHIFT_LENGTH && (
          <span>Allow {min === max ? max : min + "–" + max} min</span>
        )}
      </p>
      <div className="choices">
        {choices.map((choice, index) => (
          <button
            key={choice.id}
            className="choice"
            onClick={() => setState(chooseEncounterOption(state, choice.id))}
          >
            <strong>
              {index + 1}. {choice.label}
            </strong>
          </button>
        ))}
      </div>
    </section>
  );
}

function ResourcesPanel({
  state,
  setState,
  mode = "all",
}: {
  state: GameState;
  setState: (state: GameState) => void;
  mode?: "all" | "team" | "resources";
}) {
  const canUse = (resourceId: ResourceItemId) => {
    const resource = state.resources.find((item) => item.id === resourceId);
    if (!resource || resource.charges <= 0) return false;
    if (resource.usableWhen === "encounter")
      return Boolean(state.activeEncounterId);
    if (resource.usableWhen === "task") return state.activeTasks.length > 0;
    return true;
  };
  return (
    <section
      className="panel resources-panel"
      aria-labelledby="resources-title"
    >
      <h2 id="resources-title">
        {mode === "team"
          ? "Team"
          : mode === "resources"
            ? "Resources"
            : "Resources"}
      </h2>
      {mode !== "resources" && (
        <>
          <div className="team-list">
            {state.team.map((member) => (
              <div
                key={member.id}
                className={
                  member.busyUntil > state.minute
                    ? "team-member busy"
                    : "team-member"
                }
              >
                <strong>
                  {colleagues[member.id].name} · {member.name}
                </strong>
                {member.assignment && <span>{member.assignment.message}</span>}
                <span>
                  {member.busyUntil > state.minute
                    ? `Busy ${member.busyUntil - state.minute}m`
                    : "Available"}
                </span>
                <span>
                  Trust {member.trust} · fatigue {member.fatigue} · jobs{" "}
                  {member.recentDelegations}
                </span>
                <small>{member.role}</small>
              </div>
            ))}
          </div>
        </>
      )}
      {mode !== "team" && (
        <div className="resource-grid">
          {state.resources.map((resource) => (
            <button
              key={resource.id}
              className="resource-button"
              disabled={!canUse(resource.id)}
              title={
                resource.usableWhen === "always"
                  ? "Use any time"
                  : "Requires a live " + resource.usableWhen
              }
              onClick={() => setState(consumeResource(state, resource.id))}
            >
              <strong>{resource.label}</strong>
              <span>{resource.charges} left</span>
              <small>
                {resource.usableWhen === "always"
                  ? "Any time"
                  : resource.usableWhen === "task"
                    ? "Needs a live task"
                    : "During an encounter"}
              </small>
              <DeltaList consequence={resourceEffects[resource.id]} />
            </button>
          ))}
        </div>
      )}
    </section>
  );
}

function LogPanel({ state }: { state: GameState }) {
  return (
    <section className="panel log-panel" aria-labelledby="log-title">
      <h2 id="log-title">Shift Log</h2>
      <ol>
        {state.log.map((entry, index) => (
          <li className={entry.tone} key={`${entry.minute}-${index}`}>
            <time>{formatClock(entry.minute)}</time>
            <span>{entry.text}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}

function AcuityPanel({ state }: { state: GameState }) {
  return (
    <section className="panel details-panel" aria-labelledby="details-title">
      <h2 id="details-title">Oversight And Acuity</h2>
      <div className="acuity-grid" aria-label="Ward acuity">
        {locations
          .filter((location) =>
            ["volatile", "high", "moderate"].includes(location.risk),
          )
          .map((location) => (
            <span
              key={location.id}
              className={
                state.wardAcuity[location.id].level > 60 ||
                state.minute - state.locationLastVisited[location.id] > 28
                  ? "acuity hot"
                  : "acuity"
              }
            >
              {location.name}: acuity {state.wardAcuity[location.id].level} ·
              momentum {state.wardMomentum[location.id].pressure} ·{" "}
              {state.wardMomentum[location.id].tags.join(", ") || "steady"} ·
              seen{" "}
              {Math.max(
                0,
                state.minute - state.locationLastVisited[location.id],
              )}
              m ago
            </span>
          ))}
      </div>
      <div className="summary-grid">
        <span>
          Pressure <strong>{state.hospitalPressure}</strong>
        </span>
        <span>
          Oversight <strong>{state.oversight}</strong>
        </span>
        <span>
          Reg Sense <strong>{state.regSense}</strong>
        </span>
        <span>
          Datix <strong>{state.datix}</strong>
        </span>
        <span>
          Handover memory <strong>{handoverMemoryScore(state)}</strong>
        </span>
        <span>
          Escalations <strong>{state.escalations.length}</strong>
        </span>
      </div>
    </section>
  );
}

type DrawerId = "resources" | "team" | "log" | "bleeps" | "details";

function BottomDrawers({
  state,
  setState,
  order,
  setOrder,
}: OrderProps & {
  state: GameState;
  setState: (state: GameState) => void;
}) {
  const [openDrawer, setOpenDrawer] = useState<DrawerId | undefined>();
  const toggle = (drawer: DrawerId) =>
    setOpenDrawer(openDrawer === drawer ? undefined : drawer);
  return (
    <section className="drawer-shell" aria-label="Secondary game panels">
      <div className="drawer-tabs">
        <button
          className={openDrawer === "resources" ? "active" : ""}
          onClick={() => toggle("resources")}
        >
          Resources
        </button>
        <button
          className={openDrawer === "team" ? "active" : ""}
          onClick={() => toggle("team")}
        >
          Team
        </button>
        <button
          className={openDrawer === "log" ? "active" : ""}
          onClick={() => toggle("log")}
        >
          Log
        </button>
        <button
          className={openDrawer === "bleeps" ? "active" : ""}
          onClick={() => toggle("bleeps")}
        >
          All Bleeps
        </button>
        <button
          className={openDrawer === "details" ? "active" : ""}
          onClick={() => toggle("details")}
        >
          Details
        </button>
      </div>
      {openDrawer && (
        <div className="drawer-panel">
          {openDrawer === "resources" && (
            <ResourcesPanel
              state={state}
              setState={setState}
              mode="resources"
            />
          )}
          {openDrawer === "team" && (
            <ResourcesPanel state={state} setState={setState} mode="team" />
          )}
          {openDrawer === "log" && <LogPanel state={state} />}
          {openDrawer === "bleeps" && (
            <TaskPanel
              order={order}
              setOrder={setOrder}
              state={state}
              setState={setState}
            />
          )}
          {openDrawer === "details" && <AcuityPanel state={state} />}
        </div>
      )}
    </section>
  );
}

function DatixWarningModal({
  onDismiss,
  state,
}: {
  onDismiss: () => void;
  state: GameState;
}) {
  return (
    <div
      className="datix-warning-screen"
      role="dialog"
      aria-modal="true"
      aria-labelledby="datix-title"
    >
      <div className="datix-warning-card">
        <div className="datix-icon" aria-hidden="true">
          ⚠
        </div>
        <h2 id="datix-title">You&apos;ve Been Datixed</h2>
        <p className="datix-subtitle">
          {state.log.find((e) => e.minute === state.minute && e.tone === "bad")
            ?.text ?? state.log[0]?.text}
        </p>
        <p className="datix-body">An incident report costs 60 rank points.</p>
        <p className="datix-body">
          The form takes three minutes. Your other calls are still live.
        </p>
        <button className="datix-acknowledge" onClick={onDismiss}>
          Submit incident form <span className="datix-cost">(−3 mins)</span>
        </button>
      </div>
    </div>
  );
}

function EndScreen({
  state,
  onRestart,
}: {
  state: GameState;
  onRestart: () => void;
}) {
  const rank = endingRank(state);
  return (
    <div
      className="end-screen"
      role="dialog"
      aria-modal="true"
      aria-labelledby="end-title"
    >
      <div className="end-card">
        <h2 id="end-title">{rank}</h2>
        <p>{state.endingReason}</p>
        <p>
          Rank points {rankPoints(state)} · Achievements tonight —{" "}
          {earnedBadges(state).join(" · ") || "None"}
        </p>
        <div className="debrief-list" aria-label="Handover debrief">
          {handoverDebrief(state).map((line) => (
            <p key={line}>{line}</p>
          ))}
        </div>
        <div className="summary-grid">
          <span>
            Score <strong>{state.score}</strong>
          </span>
          <span>
            Patients stabilised <strong>{state.patientsStabilised}</strong>
          </span>
          <span>
            Emergencies handled <strong>{state.emergenciesHandled}</strong>
          </span>
          <span>
            Dangerous delays <strong>{state.dangerousDelays}</strong>
          </span>
          <span>
            Handover quality <strong>{state.handoverQuality}</strong>
          </span>
          <span>
            Handover memory <strong>{handoverMemoryScore(state)}</strong>
          </span>
          <span>
            Breaks taken <strong>{state.breaksTaken}</strong>
          </span>
          <span>
            NHS chaos survived <strong>{state.chaosSurvived}</strong>
          </span>
          <span>
            Bird status <strong>{state.birdStatus}</strong>
          </span>
          <span>
            Hospital pressure <strong>{state.hospitalPressure}</strong>
          </span>
          <span>
            Oversight <strong>{state.oversight}</strong>
          </span>
          <span>
            Reg Sense <strong>{state.regSense}</strong>
          </span>
          <span>
            Patient safety <strong>{state.patientSafety}</strong>
          </span>
          <span>
            Open tasks{" "}
            <strong>
              {state.activeTasks.filter((t) => t.source !== "treat").length}
            </strong>
          </span>
        </div>
        <button className="primary wide" onClick={onRestart}>
          Start another night
        </button>
      </div>
    </div>
  );
}

type MobileTab = "map" | "encounter" | "tasks" | "info" | "help";

function useIsMobile() {
  const [isMobile, setIsMobile] = useState(
    () => typeof window !== "undefined" && window.innerWidth < 900,
  );
  useEffect(() => {
    const mq = window.matchMedia("(max-width: 899px)");
    const update = () => setIsMobile(mq.matches);
    mq.addEventListener("change", update);
    update();
    return () => mq.removeEventListener("change", update);
  }, []);
  return isMobile;
}

function MobileHeader({
  state,
  onRestart,
}: {
  state: GameState;
  onRestart: () => void;
}) {
  return (
    <header className="mobile-header">
      <div className="mob-brand">Night Med Reg</div>
      <div className="mob-time">
        <strong>{formatClock(state.minute)}</strong>
        <small>{formatDuration(SHIFT_LENGTH - state.minute)}</small>
      </div>
      <div className="mob-vitals">
        <div className="mob-vital-row">
          <span>Stam</span>
          <div
            className="meter"
            role="meter"
            aria-label={`Stamina ${state.stamina}`}
            aria-valuenow={state.stamina}
            aria-valuemin={0}
            aria-valuemax={100}
          >
            <b style={{ width: `${state.stamina}%` }} />
          </div>
        </div>
        <div className="mob-vital-row">
          <span>Safe</span>
          <div
            className="meter"
            role="meter"
            aria-label={`Safety ${state.patientSafety}`}
            aria-valuenow={state.patientSafety}
            aria-valuemin={0}
            aria-valuemax={100}
          >
            <b style={{ width: `${state.patientSafety}%` }} />
          </div>
        </div>
      </div>
      <button
        className="mob-restart"
        onClick={onRestart}
        aria-label="Restart game"
      >
        ↺
      </button>
    </header>
  );
}

function MobileInfoTab({
  state,
  setState,
  onRestart,
}: {
  state: GameState;
  setState: (s: GameState) => void;
  onRestart: () => void;
}) {
  return (
    <div className="mobile-info-content">
      <section className="panel">
        <div className="panel-heading">
          <h2>Shift Status</h2>
          <button className="ghost" onClick={onRestart}>
            Restart
          </button>
        </div>
        <div className="clock">
          <strong>{formatClock(state.minute)}</strong>
          <span>{formatDuration(SHIFT_LENGTH - state.minute)} to 09:00</span>
        </div>
        {statRows.map(([label, key]) => {
          const value = Number(state[key]);
          return (
            <div className="meter-row" key={label}>
              <span>{label}</span>
              <div
                className="meter"
                role="meter"
                aria-label={`${label} ${value}`}
                aria-valuenow={value}
                aria-valuemin={0}
                aria-valuemax={100}
              >
                <b style={{ width: `${value}%` }} />
              </div>
              <strong>{value}</strong>
            </div>
          );
        })}
        <div className="score-grid">
          <span>
            Score <strong>{state.score}</strong>
          </span>
          <span>
            Backlog <strong>{state.pagerBacklog}</strong>
          </span>
          <span>
            Pressure <strong>{state.hospitalPressure}</strong>
          </span>
          <span>
            Oversight <strong>{state.oversight}</strong>
          </span>
          <span>
            Reg Sense <strong>{state.regSense}</strong>
          </span>
          <span>
            Bird <strong>{state.birdStatus}</strong>
          </span>
        </div>
      </section>
      <ResourcesPanel state={state} setState={setState} />
      <LogPanel state={state} />
      <AcuityPanel state={state} />
    </div>
  );
}

function MobileHelpTab() {
  return (
    <div className="mobile-help-content">
      <section className="panel">
        <div className="panel-heading">
          <h2>Quick Reference</h2>
        </div>

        <h3 className="help-section-title">The Goal</h3>
        <p className="help-body">
          Survive the night shift (21:00–09:00) as the on-call medical
          registrar. Respond to bleeps, make clinical decisions, and hand over
          safely at dawn.
        </p>

        <h3 className="help-section-title">Your Stats</h3>
        <ul className="help-list">
          <li>
            <strong>Stamina</strong> — physical energy; hits zero and you
            can&apos;t continue
          </li>
          <li>
            <strong>Focus</strong> — mental sharpness; zero ends the shift
          </li>
          <li>
            <strong>Reputation</strong> — how the team sees you; adds to your
            final rank
          </li>
          <li>
            <strong>Safety</strong> — patient safety score; never let this
            bottom out
          </li>
          <li>
            <strong>Confidence</strong> — each point adds one to your rank
          </li>
          <li>
            <strong>Caffeine</strong> — at 40 or more, save one focus when
            travelling, attending or clarifying
          </li>
        </ul>

        <h3 className="help-section-title">The Map</h3>
        <p className="help-body">
          Click a connected location to move there. Each move costs time
          (minutes). Travel through the <em>Main Corridor</em> to reach most
          areas quickly.
        </p>

        <h3 className="help-section-title">Bleeps (Tasks)</h3>
        <ul className="help-list">
          <li>New bleeps appear throughout the shift — check the Bleeps tab</li>
          <li>
            By risk puts unknown calls after high risk. Due soonest puts the
            shortest timers first.
          </li>
          <li>
            Ignoring <strong>critical</strong> tasks causes patient
            deterioration
          </li>
          <li>
            Use <em>Clarify</em> to reveal the risk. The latest update stays on
            the card.
          </li>
          <li>
            <em>Defer</em> promises a review in 15, 30 or 60 minutes. The
            original clinical deadline keeps running.
          </li>
          <li>
            <em>Escalate</em> opens a phone call. Ask for advice, a review or a
            takeover. Only an accepted takeover clears the job.
          </li>
          <li>
            Emergency calls need an immediate response. Attend and return to
            your previous case, or send the emergency team if you’re already
            busy and cover is available.
          </li>
          <li>
            Mark important tasks <em>For Handover</em> before the shift ends
          </li>
        </ul>

        <h3 className="help-section-title">Encounters</h3>
        <p className="help-body">
          At certain locations you will face a clinical scenario. Read the
          vignette, observations, examination, and investigations — then pick
          the best answer. Each question explains the reasoning after you
          commit. Visit CCU, HDU or Renal HDU on floor 6 for specialist cases.
        </p>

        <h3 className="help-section-title">Your Team</h3>
        <ul className="help-list">
          <li>
            <strong>FY1</strong> — handles simple jobs; check their trust level
          </li>
          <li>
            <strong>Trusted FY2</strong> — competent, reliable for most tasks
          </li>
          <li>
            <strong>Locum (no login)</strong> — risky delegation; use sparingly
          </li>
          <li>
            <strong>Bed Manager</strong> — logistics only
          </li>
        </ul>

        <h3 className="help-section-title">Resources</h3>
        <p>
          Open Info for the exact time, effects and requirements of each
          resource. Using one spends a charge.
        </p>
        <h3 className="help-section-title">Key Locations</h3>
        <ul className="help-list">
          <li>
            <strong>ED Resus</strong> — emergencies; volatile, time-critical
          </li>
          <li>
            <strong>MAU</strong> — admissions hub; high pressure
          </li>
          <li>
            <strong>ICU</strong> — reward good referrals; penalises vague ones
          </li>
          <li>
            <strong>Doctors&apos; Mess</strong> — rest here to restore Stamina
          </li>
          <li>
            <strong>Main Corridor</strong> — central hub linking all areas
          </li>
          <li>
            <strong>Pharmacy Hatch</strong> — closed at night; use on-call line
          </li>
        </ul>

        <h3 className="help-section-title">Tips</h3>
        <ul className="help-list">
          <li>
            Prioritise <strong>emergencies</strong> — delay costs Safety points
          </li>
          <li>Take a break in the Mess before Stamina bottoms out</li>
          <li>Clarify vague bleeps before travelling far to answer them</li>
          <li>
            Escalate to the consultant early on complex or deteriorating
            patients
          </li>
          <li>Mark unresolved tasks for handover so the day team knows</li>
        </ul>
      </section>
    </div>
  );
}

function MobileTabBar({
  active,
  onChange,
  state,
}: {
  active: MobileTab;
  onChange: (tab: MobileTab) => void;
  state: GameState;
}) {
  const taskCount = liveTasks(state).filter((t) => t.source !== "treat").length;
  const hasEncounter = Boolean(state.activeEncounterId);
  return (
    <nav className="mobile-tab-bar" aria-label="Game panels">
      <button
        className={active === "map" ? "mob-tab active" : "mob-tab"}
        onClick={() => onChange("map")}
      >
        Map
      </button>
      <button
        className={active === "encounter" ? "mob-tab active" : "mob-tab"}
        onClick={() => onChange("encounter")}
      >
        {hasEncounter ? "Encounter ●" : "Encounter"}
      </button>
      <button
        className={active === "tasks" ? "mob-tab active" : "mob-tab"}
        onClick={() => onChange("tasks")}
      >
        {taskCount > 0 ? `Bleeps ${taskCount}` : "Bleeps"}
      </button>
      <button
        className={active === "info" ? "mob-tab active" : "mob-tab"}
        onClick={() => onChange("info")}
      >
        Info
      </button>
      <button
        className={active === "help" ? "mob-tab active" : "mob-tab"}
        onClick={() => onChange("help")}
      >
        Help
      </button>
    </nav>
  );
}

export default function App() {
  const newRun = () => startNight(randomRunSeed());
  // Resume an in-progress shift if one was saved, otherwise start fresh.
  const [state, commit] = useState<GameState>(() => loadGame() ?? newRun());
  const setState = useCallback(
    (next: GameState) => {
      commit((previous) =>
        previous === state && next !== state
          ? { ...next, lastChanges: changes(state, next) }
          : previous,
      );
    },
    [state],
  );
  const hasEncounter = Boolean(currentEncounter(state));
  const isMobile = useIsMobile();
  const [order, setOrder] = useState<BleepOrder>("priority");
  const [mobileTab, setMobileTab] = useState<MobileTab>("tasks");

  // Discard any saved run and begin a new shift.
  const start = (site: Site, difficulty: Difficulty) => {
    clearGame();
    setMobileTab("tasks");
    setOrder("priority");
    commit(startNight(randomRunSeed(), site, difficulty));
  };
  const restart = () =>
    start(state.site ?? "bridge", state.difficulty ?? "standard");
  const [menu, open] = useState<PhoneMenu>();
  const emergency = pendingEmergency(state);
  const desk = (
    <>
      <ShiftDesk state={state} start={start} />
      {(menu || emergency) && (
        <Phone
          key={emergency?.id ?? "outgoing"}
          menu={menu}
          state={state}
          close={() => open(undefined)}
          commit={setState}
        />
      )}
    </>
  );

  // Persist the run whenever it changes; finished runs clear the save.
  useEffect(() => {
    saveGame(state);
    collect(state);
  }, [state]);

  useEffect(() => {
    if (state.activeEncounterId) setMobileTab("encounter");
    else setMobileTab((tab) => (tab === "encounter" ? "tasks" : tab));
  }, [state.activeEncounterId]);

  // Keyboard shortcuts for the desktop loop: act on the top bleep, or pick an
  // encounter choice by number. Ignored when the game is over, a Datix modal is
  // up, or focus is in a text field.
  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      if (
        state.ended ||
        state.datixAlert ||
        event.repeat ||
        document.querySelector("dialog[open]")
      )
        return;
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.isContentEditable)
      ) {
        return;
      }
      if (state.referral && !state.referral.outcome) {
        if (["1", "2", "3"].includes(event.key)) {
          event.preventDefault();
          setState(playReferral(state, Number(event.key) - 1));
        }
        return;
      }
      const encounter = currentEncounter(state);
      if (encounter) {
        const index = Number(event.key) - 1;
        if (!Number.isNaN(index) && index >= 0) {
          const choices = orderedEncounterChoices(state, encounter);
          if (choices[index]) {
            event.preventDefault();
            setState(chooseEncounterOption(state, choices[index].id));
          }
        }
        return;
      }
      const top = liveTasks(state, order).find(
        (task) => task.source !== "treat",
      );
      if (!top) return;
      const key = event.key.toLowerCase();
      if (key === "e" || key === "d") {
        event.preventDefault();
        if (key === "d" && !top.penaltyApplied && top.promisedAt == null)
          open({ kind: "defer", id: top.id });
        if (key === "e" && !helpOnWay(top.support))
          open({ kind: "escalate", id: top.id });
        return;
      }
      const action: Record<string, (next: GameState) => GameState> = {
        a: (s) => respondToPager(s, top.id),
        c: (s) => clarifyTask(s, top.id),
        h: (s) => markTaskForHandover(s, top.id),
        x: (s) => ignorePager(s, top.id),
      };
      const run = action[event.key.toLowerCase()];
      if (run) {
        event.preventDefault();
        setState(run(state));
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [state, order, setState]);

  if (isMobile) {
    return (
      <OpenPhone.Provider value={open}>
        <main className="app mobile-app">
          <MobileHeader state={state} onRestart={restart} />
          {desk}
          <div
            key={
              mobileTab +
              (state.activeEncounterId ?? "") +
              (state.activeEncounterStepId ?? "") +
              (state.referral?.outcome ?? "")
            }
            className="mobile-content"
          >
            {mobileTab === "map" && (
              <MapPanel state={state} setState={setState} />
            )}
            {mobileTab === "encounter" && (
              <EncounterPanel state={state} setState={setState} />
            )}
            {mobileTab === "tasks" && (
              <TaskPanel
                order={order}
                setOrder={setOrder}
                state={state}
                setState={setState}
              />
            )}
            {mobileTab === "info" && (
              <MobileInfoTab
                state={state}
                setState={setState}
                onRestart={restart}
              />
            )}
            {mobileTab === "help" && <MobileHelpTab />}
          </div>
          <MobileTabBar
            active={mobileTab}
            onChange={setMobileTab}
            state={state}
          />
          {state.datixAlert && !emergency && !state.ended && (
            <DatixWarningModal
              state={state}
              onDismiss={() => setState(dismissDatixAlert(state))}
            />
          )}
          {state.ended && <EndScreen state={state} onRestart={restart} />}
        </main>
      </OpenPhone.Provider>
    );
  }

  return (
    <OpenPhone.Provider value={open}>
      <main className="app">
        <StatsPanel state={state} onRestart={restart} />
        <div
          className={
            state.activeEncounterId ? "layout encounter-mode" : "layout"
          }
        >
          <section className="centre-column">
            {desk}
            {hasEncounter && (
              <EncounterPanel
                key={
                  state.activeEncounterId + "-" + state.activeEncounterStepId
                }
                state={state}
                setState={setState}
              />
            )}
            <MapPanel state={state} setState={setState} />
          </section>
          <aside className="right-column">
            <TaskPanel
              order={order}
              setOrder={setOrder}
              state={state}
              setState={setState}
              limit={3}
              compact
            />
          </aside>
        </div>
        <BottomDrawers
          order={order}
          setOrder={setOrder}
          state={state}
          setState={setState}
        />
        {state.datixAlert && !emergency && !state.ended && (
          <DatixWarningModal
            state={state}
            onDismiss={() => setState(dismissDatixAlert(state))}
          />
        )}
        {state.ended && <EndScreen state={state} onRestart={restart} />}
      </main>
    </OpenPhone.Provider>
  );
}
