import { useState, useRef, useEffect } from "react";
import { locations } from "./content";
import {
  attendEmergency,
  sendEmergencyTeam,
  contactName,
  currentEncounter,
  formatClock,
  deferPager,
  escalateTask,
  escalateEncounter,
  pendingEmergency,
  targetLabels,
  visibleRisk,
} from "./game";
import type {
  EscalationTarget,
  GameState,
  RequestKind,
  Support,
  LocationId,
} from "./types";

export type PhoneMenu =
  | { kind: "defer"; id: string }
  | { kind: "escalate"; id?: string };
export function Reply({
  support,
  ward,
}: {
  support?: Support;
  ward: LocationId;
}) {
  if (!support) return null;
  return (
    <p className="phone-reply">
      <b>
        {contactName(support.target, ward)} ·{" "}
        {support.status === "coming"
          ? "On the way"
          : support.status === "arrived"
            ? "Here"
            : support.status === "declined"
              ? "Declined"
              : "Advice"}
      </b>
      <br />“{support.reply}”
    </p>
  );
}

export function Phone({
  state,
  menu,
  close,
  commit,
}: {
  state: GameState;
  menu?: PhoneMenu;
  close: () => void;
  commit: (s: GameState) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [target, pick] = useState<EscalationTarget>();
  const emergency = pendingEmergency(state);
  const task = emergency ?? state.activeTasks.find((t) => t.id === menu?.id);
  const encounter = currentEncounter(state);
  const ward = task?.locationId ?? state.locationId;
  const prior = task ? task.support : state.caseSupport;
  const busy = (state.coverBusyUntil ?? 0) > state.minute;
  useEffect(() => {
    const el = ref.current!;
    if (el.showModal) el.showModal();
    else el.setAttribute("open", "");
    return () => {
      el.close?.();
    };
  }, []);
  function act(next: GameState) {
    close();
    commit(next);
  }
  function call(request: RequestKind) {
    if (!target) return;
    act(
      task
        ? escalateTask(state, task.id, target, request)
        : escalateEncounter(state, target, request),
    );
  }
  const title = emergency
    ? "Emergency bleep"
    : menu?.kind === "defer"
      ? "Promise a review"
      : target
        ? contactName(target, ward)
        : "Who do you want to call?";
  return (
    <dialog
      ref={ref}
      aria-labelledby="phone-title"
      className={"shift-guide phone" + (emergency ? " critical-call" : "")}
      onCancel={(event) => {
        event.preventDefault();
        if (!emergency) close();
      }}
    >
      <div className="desk-heading">
        <h2 id="phone-title">{title}</h2>
        {!emergency && <button onClick={close}>Cancel</button>}
      </div>
      <div className="phone-summary">
        <b>
          {locations.find((l) => l.id === ward)?.name} ·{" "}
          {formatClock(state.minute)}
        </b>
        <br />
        {task?.message ?? encounter?.title}
      </div>
      {emergency ? (
        <>
          <p>
            {emergency.status === "deteriorated"
              ? "The ward called back. The patient has deteriorated. "
              : ""}
            {encounter
              ? "Your place in “" +
                encounter.title +
                "” will be saved. You’ll return after the emergency review."
              : "Go straight to the bedside."}
          </p>
          <button
            className="respond"
            onClick={() => act(attendEmergency(state))}
          >
            Attend now · {ward === state.locationId ? 1 : 2}m
          </button>
          {encounter && (
            <button
              disabled={busy}
              onClick={() => act(sendEmergencyTeam(state))}
            >
              {busy
                ? "Cover busy until " + formatClock(state.coverBusyUntil!)
                : "Send the emergency team · 1m"}
              <small>
                Stay here. The team takes over and will be busy for 45m.
              </small>
            </button>
          )}
        </>
      ) : menu?.kind === "defer" && task ? (
        <>
          <p>
            Tell the ward when to bleep you again. The call takes one minute.
            The patient can still deteriorate.
          </p>
          {!["low", "nonsense"].includes(visibleRisk(task)) && (
            <p>
              <b>
                {task.intelLevel === 0
                  ? "Check by "
                  : "Deterioration expected at "}
                {formatClock(task.dueAt)}
              </b>
            </p>
          )}
          {([15, 30, 60] as const).map((m) => (
            <button key={m} onClick={() => act(deferPager(state, task.id, m))}>
              In {m} min · {formatClock(state.minute + m)}
            </button>
          ))}
          <p>
            The job moves to Promised reviews. Miss the review by five minutes
            and the ward chases you.
          </p>
        </>
      ) : !target ? (
        <>
          <p>
            Ask for advice, a bedside review or a handover. You keep the job
            until someone accepts it.
          </p>
          {(Object.keys(targetLabels) as EscalationTarget[]).map((t) => (
            <button key={t} onClick={() => pick(t)}>
              {contactName(t, ward)}
            </button>
          ))}
        </>
      ) : (
        <>
          <p>“I’m on call. What do you need?”</p>
          <button
            disabled={prior?.status === "advice"}
            onClick={() => call("advice")}
          >
            Talk me through it · 2m
            <small>Ask for a steer. You keep the job.</small>
          </button>
          <button onClick={() => call("review")}>
            Come and review · 2m
            <small>
              Ask them to join you. They’ll give an arrival time if they can
              come.
            </small>
          </button>
          <button onClick={() => call("takeover")}>
            Can you take over? · 2–4m
            <small>
              {busy
                ? "Cover busy until " + formatClock(state.coverBusyUntil!)
                : "Hand over responsibility if they accept. Uses cover for 45m."}
            </small>
          </button>
          <button onClick={() => pick(undefined)}>Call someone else</button>
        </>
      )}
    </dialog>
  );
}
