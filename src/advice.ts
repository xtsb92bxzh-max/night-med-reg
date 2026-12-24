// Advice is specific to the current question. The second clue must never be
// available while the player is still working through the first decision.
const advice: Record<string, [string, string]> = {
  night_bridge: [
    "How much flow is actually crossing that valve? A low gradient can be misleading when stroke volume is low.",
    "First check if stroke volume increased by a fifth. Then compare the change in gradient with the change in area.",
  ],
  night_quay: [
    "You need to measure the drug concentration. A very sensitive screening test may go off scale.",
    "Check which clotting enzyme the drug inhibits before choosing a reversal agent.",
  ],
  night_hill: [
    "Work out the vital capacity per kilo. Then ask whether she can clear her own secretions.",
    "What does a smaller pool of functional receptors do to a competitive blocker versus a depolarising agent?",
  ],
  sepsis_hypotension: [
    "Calculate the percentage change in VTI. Think about what you can infer if the outflow area is constant.",
    "Look at what’s upstream of the stone. Which intervention would deal with the infection fastest?",
  ],
  copd_hypercapnia: [
    "Compare the bicarbonate and pH to her previous gas. How long would renal compensation take?",
    "Look at the pressure difference across each assisted breath.",
  ],
  nstemi: [
    "Imagine viewing those ST changes from the opposite side of the heart.",
    "Check the previous bleed and how quickly the cath lab can take them.",
  ],
  aki_hyperkalaemia: [
    "One of those drugs has an amiloride-like effect on the principal cell.",
    "Which fluid compartment did the dialyser clear first?",
  ],
  delirium: [
    "Ask about her sleep, mobility and hallucinations before this illness.",
    "Look at the reflexes and the timing of the new drug.",
  ],
  ugi_bleed: [
    "You need something that works in minutes and something that will still be working tomorrow.",
    "The endoscopist could see the vessel. Was it bleeding, covered by clot or exposed?",
  ],
  pe_risk: [
    "Check haemodynamics first, then clinical score, RV size and biomarkers.",
    "Weigh the bleeding risk from the laparotomy against the current blood pressure trend.",
  ],
  end_of_life: [
    "Check whether the document covers this precise treatment in these circumstances.",
    "Read the two documents separately. What does each say about this particular intervention?",
  ],
  occult_sepsis_adrenal_crisis: [
    "Which hormone is principally regulated by the renin–angiotensin system?",
    "Check when the blood was taken against the drug chart.",
  ],
  silent_stemi_lbbb: [
    "Measure the ST deviation relative to the depth of the S wave.",
    "March the atrial activity through the strip independently of the QRS complexes.",
  ],
  hypercapnic_drowsiness_oxygen: [
    "Think about perfusion of poorly ventilated lung after the inspired oxygen rises.",
    "Compare how quickly the lungs and kidneys respond to a change in ventilation.",
  ],
  hyponatraemia_seizure_desmopressin: [
    "The initial goal is relief of cerebral oedema. Separate that from the 24-hour limit.",
    "Compare the sum of urine sodium and potassium with plasma sodium.",
  ],
  pe_shock_pregnancy_postpartum: [
    "Look at how the septum moves when the right ventricle is under pressure.",
    "Which oral agent has the longest track record in breastfeeding?",
  ],
  digoxin_toxicity_hyperkalaemia: [
    "Check the direction of every other QRS in the limb leads.",
    "Ask the lab whether that assay distinguishes free drug from bound drug.",
  ],
  neutropenic_sepsis_afebrile: [
    "Where does mucosal injury classically localise in profound neutropenia?",
    "Look for direct evidence that the integrity of the bowel wall has been lost.",
  ],
  aortic_dissection_mimic_stroke: [
    "Which study would show a single cause for the neurology, arm pressures and murmur?",
    "Consider the reflex effect of vasodilatation on heart rate and contractility.",
  ],
  tumour_lysis_after_steroids: [
    "Separate prevention of urate formation from removal of existing urate.",
    "How was the sample handled between collection and analysis?",
  ],
  meningitis_with_anticoagulation: [
    "Match the assay to the drug’s molecular target.",
    "Check the Gram stain, age and immune status against the spectrum of the antibiotic.",
  ],
  sickle_chest_pain_hidden_acs: [
    "Compare today’s lung fields with yesterday’s film.",
    "How could you lower the sickled fraction without raising the total haemoglobin much?",
  ],
  thyroid_storm_af: [
    "What would happen if new substrate arrived while the gland could still synthesise hormone?",
    "Where does the resin act, and does it enter the bloodstream?",
  ],
  metformin_lactic_acidosis_aki: [
    "Calculate the anion gap and use Winter’s formula to check compensation.",
    "Check both biochemical targets. A normal pH can mask residual lactate elevation.",
  ],
};
const second: Record<string, string> = {
  ccu_murmur:
    "Which set of veins drains directly into the chamber receiving the regurgitant jet?",
  ccu_broad:
    "Which interval tells you how quickly impulses reached the ventricles during the arrhythmia?",
  ccu_pacing:
    "Look at the pause immediately before each run. What rate can the ventricles sustain with complete AV block?",
  hdu_airway:
    "Sketch one respiratory cycle. What would give the patient more time to breathe out?",
  hdu_salicylate:
    "Look at the oxygen requirement and consciousness alongside the serum concentration.",
  hdu_transfusion:
    "Which weight reflects lung size? Start with six millilitres per kilo.",
  renal_citrate:
    "They still need clearance. Check what each option would do to the citrate load and bleeding risk.",
  renal_diuresis:
    "There are two separate jobs here. Stop further losses and replace lost water.",
  renal_dialysis:
    "What sets the rate of urea removal, and how is that different from the rate of fluid removal?",
};
export function caseAdvice(id: string | undefined, step: string | undefined) {
  if (!id) return undefined;
  const followUp =
    step === "review" || step === "rescue" || step === "management";
  return followUp ? (second[id] ?? advice[id]?.[1]) : advice[id]?.[0];
}
