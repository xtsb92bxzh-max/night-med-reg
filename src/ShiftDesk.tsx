import { useRef, useState } from "react";
import { badges, collection, earnedBadges, guidance } from "./feedback";
import { locations } from "./content";
import { formatClock, handoverMemoryScore, rankPoints } from "./game";
import { sites, pace, colleagues, type Site, type Difficulty } from "./nights";
import type { GameState } from "./types";

export function ShiftDesk({
  state: s,
  start,
}: {
  state: GameState;
  start: (site: Site, difficulty: Difficulty) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [site, setSite] = useState<Site>(s.site ?? "bridge");
  const [difficulty, setDifficulty] = useState<Difficulty>(
    s.difficulty ?? "standard",
  );
  const current = s.site ? sites[s.site].name : "District General";
  const collected = collection();
  const earned = earnedBadges(s);
  const last = s.lastChanges ?? [];
  return (
    <section className="desk" aria-label="Shift overview">
      <div className="desk-heading">
        <b>
          {current} · {s.difficulty ?? "standard"}
        </b>
        <span className="next-call">
          Next routine bleep ·{" "}
          {s.nextTaskSpawnAt >= 720
            ? "after shift"
            : s.activeEncounterId
              ? "after review"
              : Math.max(0, s.nextTaskSpawnAt - s.minute) + "m"}
        </span>
        <button onClick={() => dialog.current?.showModal()}>
          Shift guide &amp; new night
        </button>
      </div>
      <div className="where">
        Location · {locations.find((l) => l.id === s.locationId)?.name}
      </div>
      <div aria-live="polite" className="report">
        {s.lastChanges && <div>{s.log[0]?.text}</div>}
        {last.length > 0 && (
          <div className="change-row">
            {last.map((value) => (
              <span key={value}>{value}</span>
            ))}
          </div>
        )}
        <div className="next-step">{guidance(s)}</div>
      </div>
      <dialog
        className="shift-guide"
        ref={dialog}
        aria-labelledby="guide-title"
      >
        <div className="desk-heading">
          <h2 id="guide-title">Your night shift</h2>
          <button onClick={() => dialog.current?.close()}>Close</button>
        </div>
        <p>
          Get to 09:00 with patients safe and enough energy to hand over. Time
          moves when you act. Reading this guide costs nothing.
        </p>
        <details>
          <summary>Start a different night</summary>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              dialog.current?.close();
              start(site, difficulty);
            }}
          >
            <label>
              Hospital
              <select
                value={site}
                onChange={(e) => setSite(e.target.value as Site)}
              >
                {Object.entries(sites).map(([id, v]) => (
                  <option key={id} value={id}>
                    {v.name} · {v.theme}
                  </option>
                ))}
              </select>
            </label>
            <p>{sites[site].message}</p>
            <label>
              Difficulty
              <select
                value={difficulty}
                onChange={(e) => setDifficulty(e.target.value as Difficulty)}
              >
                {Object.entries(pace).map(([id, n]) => (
                  <option key={id} value={id}>
                    {id} ·{" "}
                    {n === 0
                      ? "usual pace"
                      : n > 0
                        ? "10m more between calls"
                        : "6m less between calls"}
                  </option>
                ))}
              </select>
            </label>
            <p>
              Starting pressure {32 - pace[difficulty]}/100. Starting a night
              replaces your current shift.
            </p>
            <button className="primary">Start selected night</button>
          </form>
        </details>
        <h3>What just happened</h3>
        <p>{s.log[0]?.text}</p>
        <p>{last.join(" · ")}</p>
        {s.log.slice(1, 4).map((entry, index) => (
          <p key={index}>
            {formatClock(entry.minute)} · {entry.text}
          </p>
        ))}
        <h3>Expected back</h3>
        <p>
          Next routine bleep ·{" "}
          {s.nextTaskSpawnAt >= 720
            ? "after shift"
            : formatClock(Math.max(s.minute, s.nextTaskSpawnAt))}
          . Routine calls wait until you finish your case.
        </p>
        {s.followUp && <p>Ward callback · {formatClock(s.followUp.due)}</p>}
        {s.team.map((m) => (
          <p key={m.id}>
            <b>
              {colleagues[m.id].name} · {m.name}
            </b>{" "}
            —{" "}
            {m.assignment
              ? formatClock(m.busyUntil) + " · " + m.assignment.message
              : m.busyUntil > s.minute
                ? "Busy until " + formatClock(m.busyUntil)
                : m.role}
          </p>
        ))}
        <details open>
          <summary>What do the buttons do?</summary>
          <p>
            <b>Attend</b> takes 5m from another ward or 1m if already there. You
            then decide what to do. Walking on the map restores oversight but
            leaves bleeps on your list.
          </p>
          <p>
            <b>Refer to surgeons</b> starts a phone call. Counter each objection
            before your patience runs out. A win gets a review. You keep the
            patient. Each move costs one minute and you can hang up at any time.
          </p>
          <p>
            <b>Clarify</b> reveals risk and can buy time. Better intel shortens
            delegation.
          </p>
          <p>
            <b>Escalate</b> lets you choose whom to call. Advice gives you a
            clue. A review gets you help at the bedside. If they arrive before
            the deadline on a waiting bleep, you gain ten minutes. An accepted
            takeover clears the job and ties up cover for 45 minutes.
          </p>
          <p>
            <b>Emergency bleeps</b> interrupt the shift. Attend now and return
            to your previous case afterwards. If you’re already with a patient,
            you can send the emergency team when cover is free.
          </p>
          <p>
            <b>Floor 6</b> has CCU, HDU and Renal HDU. Visit from MAU or the
            corridor to tackle a case. Choose one best answer per stage. These
            fictional cases are for play, not clinical guidance.
          </p>
          <p>
            <b>Delegate</b> frees you immediately. A good fit clears the call. A
            risky fit costs safety and can leave it on the list. Trust of 70
            speeds work up, fatigue of 45 slows it down. When the colleague
            returns, pressure falls by 3 for a good fit or rises by 3 for a poor
            fit.
          </p>
          <p>
            <b>Handover</b> records the problem for free. It stays live.{" "}
            <b>Defer</b> takes 1m. Promise a review in 15, 30 or 60 minutes.
            Deterioration can bring the call back earlier. Miss your promise by
            five minutes and you lose reputation. <b>Ignore</b> removes the call
            and applies its consequences straight away.
          </p>
        </details>
        <details>
          <summary>What moves the meters?</summary>
          <p>
            Zero safety, stamina or focus ends the run. At 40+ caffeine, travel,
            attending and clarifying cost one less focus. These actions burn one
            caffeine per minute.
          </p>
          <p>
            Map numbers count calls. ! means high acuity, which raises the risk
            of harder calls and worse delays. ? means over 28m since review.
            Visiting restores oversight and reduces pressure. Reg Sense above 35
            makes vague concerns more likely.
          </p>
          <p>
            Each scheduled bleep adds 8 pressure. Above 70 pressure or below 35
            oversight, new calls come 8m faster. Below 35 pressure with
            oversight above 65, you gain 6m between calls. At 100 pressure with
            a high or critical call, or zero oversight with pressure above 80,
            the shift can collapse.
          </p>
        </details>
        <details>
          <summary>Rank · {rankPoints(s)} points</summary>
          <p>
            Score {s.score} + safety {s.patientSafety} × 6 + reputation{" "}
            {s.reputation} × 3 + handover memory {handoverMemoryScore(s)} × 3 +
            oversight {s.oversight} × 2 + confidence {s.clinicalConfidence} −
            delays {s.dangerousDelays} × 90 − Datix {s.datix} × 60 − pressure{" "}
            {s.hospitalPressure} × 2.
          </p>
          <p>
            Flagging, clarifying, escalating and resolving cases build handover
            memory. At 65 the structured morning handover earns 80 extra points.
            Contain the bird for another 30.
          </p>
        </details>
        <details>
          <summary>
            Achievements · {collected.length}/{badges.length}
          </summary>
          {badges.map((b) => (
            <p key={b.label}>
              <b>{b.label}</b> ·{" "}
              {earned.includes(b.label)
                ? "Earned tonight"
                : collected.includes(b.label)
                  ? "Previously earned"
                  : b.goal}
            </p>
          ))}
        </details>
      </dialog>
    </section>
  );
}
