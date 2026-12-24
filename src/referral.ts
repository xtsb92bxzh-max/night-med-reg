import {
  addLog,
  advanceTime,
  applyConsequence,
  currentEncounter,
  pendingEmergency,
} from "./game";
import type { GameState } from "./types";

export const moves = [
  { name: "Read the report", hint: "Counter a request for evidence" },
  { name: "Quote the rota", hint: "Counter a dispute over who’s on call" },
  { name: "Get a name", hint: "Counter a refusal to document" },
];
const objections = [
  [
    "‘Have you actually seen the report?’",
    "‘What’s the clinical question?’",
    "‘Is that the final report or the provisional?’",
  ],
  [
    "‘Have you tried the other surgical team?’",
    "‘We only cover the other half of that ward.’",
    "‘Who was on take when they came in?’",
  ],
  [
    "‘Just put discussed with surgery.’",
    "‘I’d rather you didn’t put my name on that.’",
    "‘Can we keep this off the referral system?’",
  ],
];
export function objection(s: GameState) {
  const turn = s.referral?.turn ?? 0;
  const index = ((s.referral?.opening ?? 0) + turn + (turn > 1 ? 1 : 0)) % 3;
  return { index, line: objections[index][turn % 3] };
}
export function referToSurgeons(s: GameState): GameState {
  const c = currentEncounter(s);
  if (
    !c ||
    pendingEmergency(s) ||
    s.attendedTask?.emergency ||
    s.ended ||
    s.datixAlert ||
    s.referral ||
    c.id === "consultant_grilling"
  )
    return s;
  const line =
    c.id === "night_quay"
      ? "‘Yes, I saw the perforated appendix. Who’s looking after his hypertension?’"
      : c.locationId === "surgical"
        ? "‘Being on a surgical ward doesn’t make it surgical.’"
        : c.category === "absurd"
          ? "‘I’m going to stop you there.’"
          : "‘Doesn’t sound surgical. Have you tried medics?’";
  return addLog(
    {
      ...s,
      referral: {
        turn: 0,
        opening: s.rngSeed % 3,
        patience: 5,
        objections: 6,
        line,
      },
    },
    "Surgery declined the referral. You’re still on the line.",
  );
}

export function playReferral(s: GameState, move: number): GameState {
  const battle = s.referral;
  if (
    !battle ||
    pendingEmergency(s) ||
    battle.outcome ||
    s.ended ||
    s.datixAlert ||
    !s.activeEncounterId
  )
    return s;
  if (move === -1)
    return addLog(
      { ...s, referral: { ...battle, outcome: "withdrawn" } },
      "You hang up. The patient stays under medicine.",
    );
  if (!moves[move]) return s;
  const hit = move === objection(s).index;
  const patience = Math.max(0, battle.patience - (hit ? 1 : 2));
  const remaining = Math.max(0, battle.objections - (hit ? 3 : 1));
  const outcome =
    remaining === 0 ? "review" : patience === 0 ? "cutOff" : undefined;
  const line = hit
    ? [
        "‘Right. I hadn’t scrolled down that far.’",
        "‘That’s an old rota. Hang on. No, that’s me.’",
        "‘It’s double L. Why are you asking?’",
      ][move]
    : [
        "‘I can read it from here, thanks.’",
        "‘My SHO has the bleep.’",
        "‘Just write surgical reg.’",
      ][move];
  const next = advanceTime(
    {
      ...s,
      referral: {
        opening: battle.opening,
        turn: battle.turn + 1,
        patience,
        objections: remaining,
        line,
        outcome,
      },
    },
    1,
  );
  if (next.ended) return next;
  if (outcome === "review")
    return addLog(
      applyConsequence(next, { reputation: 2, score: 20 }),
      "‘I’ll come and see them. They’re still yours.’ Referral declined. Joint review agreed.",
      "good",
    );
  if (outcome === "cutOff")
    return addLog(
      applyConsequence(next, { focus: -2 }),
      "You’re back through to switchboard. Referral declined.",
      "bad",
    );
  return addLog(next, line);
}
