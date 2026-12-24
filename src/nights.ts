import type {
  Encounter,
  EncounterStep,
  TaskTemplate,
  TeamMemberId,
} from "./types";

export const sites = {
  bridge: {
    name: "Bridge End DGH",
    ward: "mau",
    theme: "Bed shortages",
    message: "Bed 14 is ready. Both hospitals are sending someone.",
    sender: "Jo · Bed manager",
    title: "One bed, two ambulances",
    vignette:
      "Mrs Cole is breathless in the assessment bay. Her monitored bed has just been promised to a transfer. The whiteboard insists she went home yesterday.",
    observations:
      "She is breathing faster and needs more oxygen than on arrival.",
    examination: "She keeps stopping halfway through sentences.",
    results: "The transfer sheet carries yesterday’s date.",
    plan: "Review Mrs Cole with the nurse and ask Jo to reconcile the transfers",
    delay: "Let both ambulances arrive before sorting the list",
    early:
      "Jo finds a duplicate booking. Mrs Cole has a monitored space, but the night nurse still needs a review plan.",
    late: "The transfer arrives. Mrs Cole is now too breathless to give her name and neither team has picked up her chart.",
    close: "Agree a joint review and give the nurse a named contact",
    callback:
      "Jo here. Mrs Cole is settled. Can you close the duplicate transfer before it acquires a third ambulance?",
    crisis:
      "Mrs Cole is worse in the assessment bay. Both teams thought the other was reviewing her.",
  },
  quay: {
    name: "Quayside General",
    ward: "surgical",
    theme: "Specialty disputes",
    message: "Surgery says medical. Medicine says surgical. Mr Bell says ouch.",
    sender: "Sam · FY2",
    title: "The patient between teams",
    vignette:
      "Mr Bell has new abdominal pain after surgery. Two referrals have crossed in the ether. Someone has written ‘kindly’ in capitals.",
    observations: "His pulse is climbing and his blood pressure is falling.",
    examination: "He looks clammy and guards his abdomen.",
    results: "Repeat bloods are filed under the previous admission.",
    plan: "Get both registrars to the bedside and retrieve the results",
    delay: "Send the referral back for a more specific question",
    early:
      "The surgical registrar joins you. Mr Bell is more alert, but his repeat blood count has fallen.",
    late: "Mr Bell has become drowsy while the referrals bounced. The recovery nurse finally finds his repeat blood count.",
    close: "Arrange a senior review together and confirm who stays with him",
    callback:
      "Sam here. Mr Bell is improving. Can we agree which team updates his daughter?",
    crisis:
      "Mr Bell is drowsy again. There is still no named team on his chart.",
  },
  hill: {
    name: "Hilltop Infirmary",
    ward: "respiratory",
    theme: "Equipment failures",
    message: "Bay 3 has stopped alarming. This is apparently the problem.",
    sender: "Priya · FY1",
    title: "The silent bay",
    vignette:
      "Ms Shah feels increasingly tired. The bedside monitor shows a perfect trace. The plug is in a socket labelled CHRISTMAS TREE ONLY.",
    observations:
      "Her breathing is shallow. The displayed pulse hasn’t changed for ten minutes.",
    examination: "She briefly opens her eyes when spoken to.",
    results: "The monitor is displaying a demonstration trace.",
    plan: "Review Ms Shah with the ward team and arrange working monitoring",
    delay: "Wait for estates to certify the socket",
    early:
      "A replacement monitor arrives. Ms Shah is talking again but the new readings keep drifting.",
    late: "Estates have certified the socket. Ms Shah is now difficult to rouse and the nurse needs help.",
    close: "Bring in senior support and agree who will repeat the checks",
    callback:
      "Priya here. Ms Shah is brighter. Can we get the demo monitor removed before it goes back into circulation?",
    crisis:
      "Ms Shah is harder to wake. The temporary monitor has gone to another ward.",
  },
} as const;
export type Site = keyof typeof sites;
export const pace = { supported: 10, standard: 0, relentless: -6 };
export type Difficulty = keyof typeof pace;
export const colleagues: Record<TeamMemberId, { name: string; reply: string }> =
  {
    fy1: {
      name: "Priya",
      reply: "Sorted. I made a list. Then I made a list of the lists.",
    },
    trusted_fy2: {
      name: "Sam",
      reply: "All done. I’ve left a plan the next shift can actually read.",
    },
    locum_no_login: {
      name: "Kit",
      reply: "Done on paper. IT says my password will arrive by post.",
    },
    bed_manager: {
      name: "Jo",
      reply: "Sorted. I’ve even persuaded the spreadsheet.",
    },
  };
export function opening(
  site: Site,
  outcome?: "stable" | "urgent",
): TaskTemplate {
  const s = sites[site],
    stable = outcome === "stable";
  return {
    id: "night_" + site + (outcome ? "_" + outcome : ""),
    locationId: s.ward,
    source: stable ? "system" : "pager",
    message: stable ? s.callback : outcome ? s.crisis : s.message,
    sender: s.sender,
    claimedUrgency: stable ? "Close the loop" : "Review requested",
    trueUrgency: stable ? "low" : outcome ? "critical" : "high",
    category: stable ? "routine" : "urgent",
    timeToDeterioration: stable ? 45 : 18,
    weight: 1,
    encounterId: outcome ? undefined : "night_" + site,
    revealAtIntel2: outcome
      ? s[stable ? "callback" : "crisis"]
      : s.observations,
    ignored: stable
      ? { reputation: -3 }
      : { patientSafety: -12, dangerousDelays: 1, datix: 1 },
    handledWell: stable
      ? { time: 4, reputation: 4, score: 35 }
      : { time: 9, patientSafety: 6, patientsStabilised: 1, score: 25 },
    riskyDelegateTo: stable
      ? []
      : ["fy1", "trusted_fy2", "bed_manager", "locum_no_login"],
  };
}
export const nightEncounters: Encounter[] = (Object.keys(sites) as Site[]).map(
  (site) => {
    const s = sites[site];
    const first: EncounterStep = {
      id: "call",
      title: "First contact",
      vignette: s.vignette,
      observations: s.observations,
      examination: s.examination,
      investigations: [s.results],
      choices: [
        {
          id: "best",
          label: s.plan,
          detail: "Get everyone working from the same information.",
          feedback: s.early,
          consequence: { time: 6, focus: -2, patientSafety: 3 },
          nextStepId: "review",
        },
        {
          id: "phone",
          label: "Ask the nurse to stay while you call for support",
          detail: "Keep someone at the bedside while you coordinate.",
          feedback: "Help is coming. The nurse calls back with an update.",
          consequence: { time: 9, reputation: 2, focus: -3 },
          nextStepId: "review",
        },
        {
          id: "unsafe",
          label: s.delay,
          detail: "Leave the ward holding the problem.",
          feedback: s.late,
          consequence: { time: 12, patientSafety: -7, dangerousDelays: 1 },
          unsafe: true,
          nextStepId: "rescue",
        },
      ],
    };
    function follow(rescue: boolean): EncounterStep {
      return {
        id: rescue ? "rescue" : "review",
        title: rescue ? "Urgent call back" : "Joint review",
        vignette: rescue ? s.late : s.early,
        observations: rescue
          ? "The bedside team reports further deterioration."
          : "The trend still needs watching.",
        examination: rescue
          ? "Less responsive than at first contact."
          : "Responds to voice.",
        investigations: [
          rescue ? "An urgent review is overdue." : "Repeat checks are due.",
        ],
        choices: [
          {
            id: "best",
            label: s.close,
            detail:
              "Stay until the plan is agreed. Expect an update in 30 minutes.",
            feedback: "The team has a plan. They’ll ring back in 30 minutes.",
            consequence: {
              time: rescue ? 15 : 8,
              patientSafety: 6,
              score: 55,
              patientsStabilised: 1,
              handoverQuality: 4,
            },
          },
          {
            id: "partial",
            label: "Leave a written plan with the nurse in charge",
            detail: "A quicker handoff with a scheduled call in 30 minutes.",
            feedback: "The nurse takes the plan and sets a 30-minute reminder.",
            consequence: { time: 5, focus: -3, score: 15 },
          },
          {
            id: "unsafe",
            label: "Leave without confirming ownership",
            detail: "The ward is still waiting for a decision.",
            feedback:
              "Nobody takes over. The ward will call again in 12 minutes.",
            unsafe: true,
            consequence: {
              time: 2,
              patientSafety: -6,
              reputation: -4,
              datix: 1,
            },
          },
        ],
      };
    }
    return {
      ...first,
      id: "night_" + site,
      title: s.title,
      locationId: s.ward,
      category: "urgent",
      steps: [first, follow(false), follow(true)],
    };
  },
);

// One site-specific systems call replaces a normal spawn after midnight.
export function midnightCall(site: Site, closedLoop: boolean): TaskTemplate {
  const details = {
    bridge: [
      "The bed board has allocated a mattress to the fire exit.",
      "Jo has found an empty bay. The fire exit can resume its substantive role.",
      "Jo is still untangling the duplicate bookings. Two transfers are waiting.",
    ],
    quay: [
      "Two specialties have referred the same patient to each other. The system now lists a third specialty called Other.",
      "Sam has both teams on one call. They just need a named lead.",
      "The referrals have bounced back to the ward. Nobody has accepted the transfer.",
    ],
    hill: [
      "Estates have delivered six monitor stands. The monitors are coming in a separate financial year.",
      "Priya found the loan kit. Can you arrange collection?",
      "The loan kit is still booked out to Bay 3. Two more beds are closed.",
    ],
  }[site];
  return {
    id: "midnight_" + site,
    locationId: sites[site].ward,
    source: "system",
    sender: sites[site].sender,
    message: details[0],
    claimedUrgency: "Site update",
    category: "ambiguous",
    trueUrgency: closedLoop ? "low" : "medium",
    timeToDeterioration: 30,
    weight: 1,
    vague: true,
    revealAtIntel1: details[closedLoop ? 1 : 2],
    revealAtIntel2: closedLoop
      ? "Your earlier follow-up freed the team. Jo can finish the admin."
      : "The earlier job is still causing trouble. Jo can coordinate the fix.",
    handledWell: {
      time: closedLoop ? 3 : 9,
      chaosSurvived: 1,
      score: 35,
      reputation: 3,
    },
    ignored: closedLoop
      ? { reputation: -1 }
      : { reputation: -5, patientSafety: -4 },
    delegableTo: ["bed_manager"],
  };
}
