import { questionStep, type Question } from "./clinical";
import type { Encounter, TaskTemplate, TeamMemberId } from "./types";

export const sites = {
  bridge: {
    name: "Bridge End DGH",
    ward: "mau",
    theme: "Bed shortages",
    message: "Bed 14 is ready. Both hospitals are sending someone.",
    sender: "Jo · Bed manager",
    title: "One bed, two ambulances",
    observations:
      "She is breathing faster and needs more oxygen than on arrival.",
    callback: "Mrs Cole’s settled. Can you cancel the second transfer?",
    crisis:
      "Mrs Cole is worse in the assessment bay. Both teams thought the other was reviewing her.",
  },
  quay: {
    name: "Quayside General",
    ward: "surgical",
    theme: "Specialty disputes",
    message:
      "Mr Bell’s CT is back. Perforated appendix. Surgery want a medical review.",
    sender: "Sam · FY2",
    title: "The patient between teams",
    observations: "His pulse is climbing and his blood pressure is falling.",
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
    observations:
      "Her breathing is shallow. The displayed pulse hasn’t changed for ten minutes.",
    callback:
      "Priya here. Ms Shah’s stable on the ventilator. Can we get the demo monitor removed before it goes back into circulation?",
    crisis:
      "Ms Shah’s airway pressures are rising. The ventilator keeps alarming.",
  },
} as const;
export type Site = keyof typeof sites;
export const pace = { supported: 10, standard: 0, relentless: -6 };
export type Difficulty = keyof typeof pace;
export const colleagues: Record<TeamMemberId, { name: string; reply: string }> =
  {
    fy1: {
      name: "Priya",
      reply: "Done. I’ve put it in the notes.",
    },
    trusted_fy2: {
      name: "Sam",
      reply: "Reviewed. I’ll hand over to the day SHO.",
    },
    locum_no_login: {
      name: "Kit",
      reply: "Done on paper. IT says my password will arrive by post.",
    },
    bed_manager: {
      name: "Jo",
      reply: "Sorted. Can I have that bed now?",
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
const admission: Record<Site, [Question, Question, string]> = {
  bridge: [
    [
      "Mrs Cole is in pulmonary oedema. Her monitored bed has been booked twice. Echo on admission showed a calcified aortic valve, area 0.76 cm², mean gradient 28 mmHg, LVEF 28% and stroke volume index 26 mL/m². Rhythm is sinus.",
      "Which test after stabilisation best distinguishes true severe stenosis from incomplete opening due to poor flow?",
      [
        "Low-dose dobutamine stress echo",
        "Exercise stress echo",
        "Adenosine stress perfusion MRI",
        "Repeat resting echo after a dose of nitrate",
        "Transoesophageal Doppler of pulmonary venous flow",
      ],
      "Reduced EF, low stroke volume and discordant area and gradient suggest classical low-flow, low-gradient aortic stenosis. Increasing flow can show whether the valve area remains fixed.",
    ],
    [
      "Jo has found the duplicate booking. An old stress study turns up under Mrs Cole’s previous surname. Stroke volume rose by 26%, mean gradient from 27 to 46 mmHg and valve area from 0.75 to 0.79 cm².",
      "How would you interpret the old study?",
      [
        "True severe stenosis with flow reserve",
        "Pseudo-severe stenosis with flow reserve",
        "True severe stenosis without flow reserve",
        "Paradoxical low-flow stenosis with preserved EF",
        "Indeterminate severity due to inadequate augmentation",
      ],
      "Stroke volume rose by more than 20%, demonstrating flow reserve. The mean gradient exceeded 40 mmHg while the valve area remained below 1 cm², supporting true severe stenosis.",
    ],
    "Mrs Cole needs CPAP while the bed manager finds a monitored space.",
  ],
  quay: [
    [
      "Mr Bell has a perforated appendix. ‘They said he’s medical because he takes amlodipine.’ He needs theatre now. He also takes dabigatran. Last dose two hours ago, creatinine clearance 22 mL/min. INR 1.1. Surgery ask if there’s active drug.",
      "Which available assay is best for quantifying residual anticoagulant activity?",
      [
        "Dabigatran-calibrated dilute thrombin time",
        "Unfractionated heparin anti-Xa assay",
        "Prothrombin time with a sensitive thromboplastin",
        "Activated partial thromboplastin time",
        "Standard thrombin time without dilution",
      ],
      "Calibrated dilute thrombin time measures dabigatran activity. Standard thrombin time is very sensitive but rapidly goes off scale. A normal INR is unhelpful here.",
    ],
    [
      "The urgent sample shows a substantial drug level. Mr Bell is hypotensive despite resuscitation and antibiotics. Anaesthetics and surgery are ready for immediate source control.",
      "Which specific reversal strategy is indicated?",
      [
        "IV idarucizumab",
        "IV andexanet alfa",
        "Four-factor PCC plus IV vitamin K",
        "Protamine by slow IV injection",
        "Haemodialysis before induction",
      ],
      "Idarucizumab binds dabigatran and is indicated when urgent surgery requires rapid reversal. Dialysis removes dabigatran but takes time. Andexanet targets factor Xa inhibitors.",
    ],
    "The anaesthetist rings again. Mr Bell now needs vasopressor support.",
  ],
  hill: [
    [
      "Ms Shah has myasthenia gravis. The monitor reads 72. You count 118. It’s on demo mode. With a working monitor her saturation is 97% on air. She has a weak cough and pools saliva. Vital capacity has fallen from 1.6 to 0.8 L in two hours. Weight 65 kg. PaCO₂ 5.6 kPa.",
      "Which respiratory strategy is most appropriate now?",
      [
        "Urgent anaesthetic airway control and invasive ventilation",
        "Trial of NIV with mechanical cough assistance",
        "High-flow nasal oxygen with serial blood gases",
        "CPAP and continuous capnography",
        "Intensive chest physiotherapy and repeat spirometry",
      ],
      "Rapidly falling vital capacity, now about 12 mL/kg, and bulbar weakness with poor secretion clearance put the airway at risk. Oxygen saturation can be preserved until late.",
    ],
    [
      "Ms Shah is intubated. Neurology arrange plasma exchange. The anaesthetist asks which response to neuromuscular blockade is typical of untreated generalised myasthenia.",
      "Which combination is expected in the absence of anticholinesterase treatment?",
      [
        "Resistance to suxamethonium and sensitivity to rocuronium",
        "Sensitivity to suxamethonium and resistance to rocuronium",
        "Increased sensitivity to both agents",
        "Resistance to both agents",
        "Normal response to suxamethonium and resistance to rocuronium",
      ],
      "Fewer functional acetylcholine receptors reduce sensitivity to depolarising block and increase sensitivity to non-depolarising block. Anticholinesterases can prolong suxamethonium action.",
    ],
    "Ms Shah has an apnoeic episode before the airway team arrive.",
  ],
};
export const nightEncounters: Encounter[] = (Object.keys(sites) as Site[]).map(
  (site) => {
    const s = sites[site],
      [a, b, worse] = admission[site];
    const first = questionStep(a, "opening", "call");
    const review = questionStep(b, "followup", "review");
    const rescue = {
      ...review,
      id: "rescue",
      vignette: worse + " " + review.vignette,
    };
    return {
      ...first,
      id: "night_" + site,
      title: s.title,
      locationId: s.ward,
      category: "urgent",
      steps: [first, review, rescue],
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
