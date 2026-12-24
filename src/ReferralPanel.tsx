import type { GameState } from "./types";
import { moves, objection, playReferral } from "./referral";

function Portrait({ surgery = false }: { surgery?: boolean }) {
  return (
    <svg
      viewBox="0 0 76 78"
      width="76"
      height="78"
      aria-hidden="true"
      fill="none"
      stroke="#13283a"
      strokeWidth="2.6"
      strokeLinejoin="round"
    >
      <path
        fill={surgery ? "#218779" : "#5083c2"}
        d="M6 76v-9q0-11 20-14h24q20 3 20 14v9Z"
      />
      <path
        fill={surgery ? "#efba92" : "#ac6745"}
        d="M28 44v12l10 11 10-11V44M15 22v10q-7-4-5 5 1 6 7 6 4 11 21 11t21-11q6 0 7-6 2-9-5-5V22Q60 6 38 6T15 22Z"
      />
      {surgery ? (
        <>
          <path fill="#88d7c2" d="M12 27Q6 8 21 7q17-9 34 0 15 1 9 20L38 23Z" />
          <path fill="#d0efe8" d="M16 38l22-4 22 4-4 13q-18 11-36 0Z" />
          <path d="M25 41h26m-23 5h20" stroke="#68a79c" />
        </>
      ) : (
        <>
          <path
            fill="#252238"
            d="M14 33Q5 21 13 13q0-8 10-7 9-9 21-2 15-3 16 7 9 4 2 21l-9-14q-13 8-29 2Z"
          />
          <path d="M30 46h15M20 55v10q6 10 12 0v-6m23-4v13" />
          <circle cx="55" cy="69" r="4" fill="white" />
        </>
      )}
      <path d="M23 27l10 2m10 0 10-2M29 31v4m18-4v4" />
    </svg>
  );
}

export function ReferralPanel({
  state,
  setState,
}: {
  state: GameState;
  setState: (s: GameState) => void;
}) {
  const battle = state.referral!;
  const play = (index: number) => setState(playReferral(state, index));
  return (
    <section className="referral" aria-label="Surgical referral battle">
      <div className="ref-top">
        <b>Referral tennis</b>
        <span>Round {battle.turn + 1} · 1 min per move</span>
      </div>
      <div className="ref-court">
        <div>
          <Portrait />
          <b>Med reg</b>
          <span>Patience {battle.patience}/5</span>
          <meter min={0} max={5} value={battle.patience} />
        </div>
        <b>VS</b>
        <div>
          <Portrait surgery />
          <b>Surgical reg</b>
          <span>Objections {battle.objections}/6</span>
          <meter min={0} max={6} value={battle.objections} />
        </div>
      </div>
      <div className="ref-line" aria-live="polite">
        {battle.line}
        <strong>{objection(state).line}</strong>
      </div>
      <p>
        They’ve refused the transfer. Get a bedside review before you run out of
        patience.
      </p>
      <div className="ref-moves">
        {moves.map((move, index) => (
          <button key={move.name} onClick={() => play(index)}>
            <b>
              {index + 1}. {move.name}
            </b>
            <small>{move.hint}</small>
          </button>
        ))}
      </div>
      <button onClick={() => play(-1)}>Hang up</button>
    </section>
  );
}
