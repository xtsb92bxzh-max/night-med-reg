import type {
  Encounter,
  EncounterChoice,
  EncounterStep,
  LocationId,
  TaskTemplate,
} from "./types";

// The first answer is the key in the authored data only. The UI shuffles at
// each stage and exposes the explanation only once the player has committed.
export type Question = [
  stem: string,
  question: string,
  answers: [string, string, string, string, string],
  explanation: string,
  incidentOptions?: (1 | 2 | 3 | 4)[],
];
export function options(
  q: Question,
  stage: "assessment" | "management" | "opening" | "followup",
): EncounterChoice[] {
  const first = stage === "assessment" || stage === "opening";
  const night = stage === "opening" || stage === "followup";
  return q[2].map((label, i) => {
    const right = i === 0;
    const id = right ? "best" : i === 1 ? "unsafe" : "alternative_" + i;
    const callback =
      stage === "followup"
        ? right
          ? " The ward will call in 30 min."
          : " The nurse will ring again in 12 min."
        : "";
    return {
      id: stage === "assessment" ? "assessment_" + id : id,
      label,
      nextStepId: first
        ? night
          ? right
            ? "review"
            : "rescue"
          : "management"
        : undefined,
      feedback:
        (right ? "Correct. " : "Best answer — " + q[2][0] + ". ") +
        q[3] +
        callback,
      unsafe: !right,
      consequence: right
        ? first
          ? {
              time: 5,
              focus: -1,
              patientSafety: 2,
              score: 35,
              clinicalConfidence: 2,
            }
          : {
              time: 8,
              focus: -2,
              patientSafety: 5,
              patientsStabilised: 1,
              handoverQuality: 3,
              score: 95,
            }
        : {
            time: first ? 6 : 9,
            focus: -2,
            patientSafety: first ? -3 : -6,
            score: first ? -10 : -25,
            reputation: -1,
            ...(q[4]?.some((index) => index === i)
              ? { datix: 1, dangerousDelays: 1 }
              : {}),
          },
    };
  });
}
export function questionStep(
  q: Question,
  stage: "assessment" | "management" | "opening" | "followup",
  id: string = stage,
): EncounterStep {
  return {
    id,
    vignette: q[0],
    prompt: q[1],
    observations: "",
    examination: "",
    investigations: [],
    choices: options(q, stage),
  };
}
export function clinicalCase(
  id: string,
  locationId: LocationId,
  title: string,
  a: Question,
  b: Question,
  category: Encounter["category"] = "emergency",
): Encounter {
  const first = questionStep(a, "assessment"),
    last = questionStep(b, "management");
  return {
    ...first,
    id,
    title,
    category,
    locationId,
    choices: last.choices,
    steps: [first, last],
  };
}

export const units = ["ccu", "hdu", "renal_hdu"] as const;
export const unitNames = { ccu: "CCU", hdu: "HDU", renal_hdu: "Renal HDU" };
type Unit = (typeof units)[number];
function unitCase(
  ward: Unit,
  id: string,
  title: string,
  message: string,
  advice: string,
  a: Question,
  b: Question,
) {
  const encounter = clinicalCase(id, ward, title, a, b);
  const task: TaskTemplate = {
    id: "unit_" + id,
    locationId: ward,
    encounterId: id,
    message,
    sender: unitNames[ward] + " nurse in charge",
    source: "pager",
    category: "emergency",
    trueUrgency: "critical",
    claimedUrgency: "Immediate review",
    weight: 6,
    timeToDeterioration: 10,
    ignored: { patientSafety: -10, datix: 1, dangerousDelays: 1 },
    handledWell: {},
    revealAtIntel2: a[0],
    riskyDelegateTo: ["fy1", "trusted_fy2", "locum_no_login", "bed_manager"],
  };
  return { encounter, task, advice };
}
export const unitCases = [
  unitCase(
    "ccu",
    "ccu_murmur",
    "Shock after an inferior infarct",
    "Four days after PCI. Sudden pulmonary oedema, BP 76/46.",
    "Compare the right-sided oxygen saturations with the wedge trace.",
    [
      "Day four after an inferior STEMI. A 71-year-old develops pulmonary oedema and shock. There is a soft apical systolic murmur. The LV looks hyperdynamic. Wedge pressure 30 mmHg with V waves to 55. Oxygen saturations RA 61%, RV 62%, PA 62%.",
      "Which mechanical complication best accounts for the catheter data?",
      [
        "Posteromedial papillary muscle rupture",
        "Inferobasal ventricular septal rupture",
        "Contained LV free wall rupture",
        "Right ventricular infarction",
        "Dynamic LV outflow obstruction",
      ],
      "Acute severe mitral regurgitation produces large wedge V waves and may have a quiet murmur. A ventricular septal rupture would typically produce a right-sided saturation step-up.",
    ],
    [
      "The surgical team are mobilising. Transthoracic echo shows a flail leaflet but the wall-hugging jet looks small. The patient remains in shock.",
      "Which additional finding on transoesophageal echo most strongly supports severe regurgitation?",
      [
        "Systolic flow reversal in the pulmonary veins",
        "Diastolic flow reversal in the descending aorta",
        "Systolic flow reversal in the hepatic veins",
        "Prolonged mitral pressure half-time",
        "A low transmitral E wave velocity",
      ],
      "Pulmonary venous systolic reversal supports severe MR. Eccentric jets can look small through wall attachment. Hepatic vein reversal points to severe tricuspid regurgitation.",
    ],
  ),
  unitCase(
    "ccu",
    "ccu_broad",
    "An irregular wide-complex rhythm",
    "Irregular tachycardia over 220. He’s just lost consciousness.",
    "Look at the shortest RR interval and whether the QRS morphology changes from beat to beat.",
    [
      "A 28-year-old has a pulse but is unresponsive, BP 66/40. ECG shows an irregular broad-complex tachycardia with varying QRS widths and a shortest RR of 190 ms. The defibrillator reliably marks each R wave. The arrest team are present.",
      "Which rhythm intervention takes priority?",
      [
        "Synchronised DC cardioversion",
        "IV procainamide infusion",
        "IV amiodarone infusion",
        "Unsynchronised defibrillation",
        "IV adenosine with continuous ECG",
      ],
      "With a pulse, profound instability and reliable synchronisation, urgent synchronised cardioversion takes priority. The irregular rhythm and very short RR suggest pre-excited AF.",
      [2, 4],
    ],
    [
      "After synchronised cardioversion sinus rhythm returns. PR 88 ms with a slurred QRS upstroke. An older exercise test shows persistent pre-excitation. He asks what made the previous episode dangerous.",
      "Which measurement most directly identifies rapid antegrade pathway conduction?",
      [
        "Shortest pre-excited RR in AF of 190 ms",
        "Sinus PR interval of 88 ms",
        "Baseline QRS width of 146 ms",
        "AV nodal effective refractory period of 240 ms",
        "Retrograde pathway conduction during ventricular pacing",
      ],
      "A shortest pre-excited RR of 250 ms or less during AF suggests a pathway capable of dangerously rapid forward conduction. The resting PR does not measure this risk.",
    ],
  ),
  unitCase(
    "ccu",
    "ccu_pacing",
    "Collapse on the pacing ward",
    "Recurrent polymorphic VT. Pulse back between runs.",
    "Print the strip before the first broad complex. Check the QT on a conducted beat.",
    [
      "A patient with complete heart block is awaiting pacing. Self-terminating runs of polymorphic VT follow long pauses. Between runs HR 32, QTc 630 ms, K 4.6, magnesium normal. Defibrillator pads are on and there is a pulse.",
      "Which IV treatment is indicated immediately for this pattern?",
      [
        "Magnesium sulphate",
        "Amiodarone",
        "Flecainide",
        "Verapamil",
        "Procainamide",
      ],
      "Pause-dependent polymorphic VT with a prolonged QT is torsades de pointes. IV magnesium is indicated even with a normal serum magnesium.",
      [1, 4],
    ],
    [
      "Despite magnesium, correction of reversible factors and withdrawal of QT-prolonging drugs, another run follows a long pause. The ventricular escape rate remains 32. A temporary pacing wire is available.",
      "Which strategy most directly suppresses the trigger pending permanent pacing?",
      [
        "Temporary ventricular pacing at a faster rate",
        "Temporary ventricular pacing at 30 per minute",
        "Atrial pacing above the sinus rate",
        "IV beta blockade to slow the sinus rate",
        "An amiodarone infusion to suppress ectopy",
      ],
      "Faster ventricular pacing prevents the long pauses that initiate acquired torsades. Atrial pacing cannot reliably drive the ventricle in complete heart block.",
    ],
  ),
  unitCase(
    "hdu",
    "hdu_airway",
    "Sudden hypotension after intubation",
    "Ventilator pressure alarm. BP 62/36 following intubation.",
    "Check whether expiratory flow reaches zero before the next breath.",
    [
      "A patient ventilated for severe asthma suddenly becomes hypotensive. Peak pressure 56, plateau 29 cmH₂O. Chest movement is symmetrical with very prolonged expiration. Bilateral lung sliding is present. Expiratory flow has not returned to zero when the next breath starts.",
      "Which immediate manoeuvre best tests and relieves the likely cause of shock?",
      [
        "Briefly disconnect the circuit to allow exhalation",
        "Increase external PEEP by 10 cmH₂O",
        "Perform right needle thoracostomy",
        "Increase the inspiratory time",
        "Increase the mandatory respiratory rate",
      ],
      "Dynamic hyperinflation impairs venous return. Brief circuit disconnection permits exhalation and can rapidly restore blood pressure. Tension pneumothorax still warrants immediate consideration.",
      [4],
    ],
    [
      "The ICU registrar briefly disconnects the circuit. A prolonged hiss is followed by BP 110/68. Sedation is adequate and the patient is passive. Measured intrinsic PEEP is 14 cmH₂O, PaCO₂ 9.2 kPa, pH 7.24.",
      "Which ventilator adjustment would most reduce further gas trapping?",
      [
        "Lower the respiratory rate and increase inspiratory flow",
        "Raise the rate and maintain tidal volume",
        "Reduce inspiratory flow and extend inspiratory time",
        "Increase tidal volume at the same rate",
        "Match external PEEP to measured intrinsic PEEP",
      ],
      "Reduce minute ventilation and shorten inspiration to allow more time to exhale. Trying to normalise CO₂ by raising ventilation can worsen dynamic hyperinflation.",
      [1, 3],
    ],
  ),
  unitCase(
    "hdu",
    "hdu_salicylate",
    "Tachypnoea despite a normal pH",
    "New confusion and hypoxaemia after an overdose. Gas just back.",
    "Calculate the anion gap and compare measured CO₂ with respiratory compensation.",
    [
      "An adult with tinnitus and vomiting is confused, RR 36. Arterial pH 7.45, PaCO₂ 2.4 kPa (18 mmHg), HCO₃ 12 mmol/L. Na 140, Cl 101, albumin 41 g/L. Lactate 1.8.",
      "Which combination best describes this gas?",
      [
        "High anion gap acidosis with respiratory alkalosis",
        "High anion gap acidosis with appropriate compensation",
        "Chronic respiratory alkalosis with renal compensation",
        "Normal anion gap acidosis with respiratory alkalosis",
        "High anion gap acidosis with respiratory acidosis",
      ],
      "The gap is 27. Expected PaCO₂ is about 26 ± 2 mmHg. A measured 18 indicates an additional respiratory alkalosis, typical of salicylate poisoning.",
    ],
    [
      "Salicylate is 620 mg/L and falling slowly with IV bicarbonate. Confusion worsens, pulmonary oedema now requires oxygen and urine output is falling. Toxicology and intensive care are on the line.",
      "Which additional intervention is most appropriate now?",
      [
        "Arrange urgent intermittent haemodialysis",
        "Continue alkalinisation until a concentration above 900 mg/L",
        "Start repeated charcoal as sole enhanced elimination",
        "Use forced diuresis to increase renal clearance",
        "Start charcoal haemoperfusion in preference to available haemodialysis",
      ],
      "Neurological deterioration and new hypoxaemia warrant urgent extracorporeal removal even below concentration thresholds. Intermittent haemodialysis clears salicylate and corrects acid–base disturbance.",
    ],
  ),
  unitCase(
    "hdu",
    "hdu_transfusion",
    "Breathlessness during transfusion",
    "Sudden hypoxia during plasma transfusion. Oxygen requirement rising.",
    "Compare the pre-transfusion fluid balance, filling pressures and change in BP.",
    [
      "During plasma transfusion for bleeding, SpO₂ drops to 81%. The transfusion has been stopped, oxygen given and the lab alerted. New bilateral alveolar shadowing, fever, BP 86/50. Pre-transfusion lungs clear. Fluid balance neutral, normal left atrial pressure on echo and no evidence of haemolysis. No other ARDS risk factor.",
      "Which transfusion complication best fits the pattern?",
      [
        "Transfusion-related acute lung injury",
        "Transfusion-associated circulatory overload",
        "Acute haemolytic transfusion reaction",
        "Isolated febrile non-haemolytic reaction",
        "IgA-mediated anaphylaxis",
      ],
      "New hypoxaemia with bilateral pulmonary oedema within six hours and no substantial left atrial hypertension supports TRALI. Circulatory overload is less likely. Sepsis also needs exclusion.",
    ],
    [
      "Intubation is required. His actual weight is 112 kg, predicted body weight 60 kg. On FiO₂ 0.65 and PEEP 10, PaO₂ is 9.1 kPa. Plateau pressure is 34 cmH₂O on a tidal volume of 560 mL.",
      "Which initial tidal volume best fits a lung-protective strategy?",
      ["360 mL", "480 mL", "560 mL", "670 mL", "900 mL"],
      "About 6 mL/kg predicted body weight gives 360 mL. Lung size tracks height and sex rather than actual weight. Reassess plateau pressure and gas exchange.",
    ],
  ),
  unitCase(
    "renal_hdu",
    "renal_citrate",
    "Falling calcium on filtration",
    "Filter running. Systemic ionised calcium falling despite replacement.",
    "Check the total to ionised calcium ratio using the same units for both.",
    [
      "A patient in shock with liver dysfunction is on continuous filtration with regional citrate anticoagulation. Systemic ionised calcium 0.84 mmol/L despite increasing replacement, total calcium 2.60 mmol/L. Post-filter ionised calcium 0.30. pH 7.21, anion gap rising.",
      "Which complication best explains these results?",
      [
        "Citrate accumulation from impaired metabolism",
        "Net citrate overload with preserved metabolism",
        "Inadequate citrate delivery to the filter",
        "Excess calcium loss from an isolated dialysate error",
        "Hypoalbuminaemia causing pseudohypocalcaemia",
      ],
      "The measured total to ionised calcium ratio is 3.1. A rising ratio above 2.5 with acidosis and escalating calcium needs suggests citrate accumulation. Metabolised citrate excess tends to cause alkalosis.",
    ],
    [
      "The ratio rises further. Calcium support and resuscitation are under way. The patient has active GI bleeding and still needs continuous renal replacement.",
      "Which change best addresses the cause while maintaining renal support?",
      [
        "Stop citrate and continue filtration initially without anticoagulation",
        "Increase citrate delivery at the same blood flow",
        "Reduce effluent flow and maintain citrate delivery",
        "Continue citrate unchanged and increase calcium alone",
        "Substitute systemic unfractionated heparin at a therapeutic dose",
      ],
      "Stopping citrate removes the ongoing load. Anticoagulant-free filtration can be used in active bleeding, with close monitoring of the circuit and systemic calcium.",
      [1, 4],
    ],
  ),
  unitCase(
    "renal_hdu",
    "renal_diuresis",
    "Unexpected polyuria",
    "Sodium rising quickly after fluids. Urine output now 650 mL an hour.",
    "Plot the sodium against time and check whether the urine has suddenly become dilute.",
    [
      "A malnourished patient with chronic hyponatraemia has received saline for hypovolaemia. Sodium has risen from 105 to 116 mmol/L in eight hours. Urine osmolality has fallen from 580 to 72 mOsm/kg. Saline has been stopped.",
      "Which mechanism best explains the sudden acceleration?",
      [
        "Suppression of non-osmotic vasopressin release",
        "Persistent SIADH with desalination",
        "Glucose-driven osmotic diuresis",
        "Increased medullary urea concentration",
        "An increase in collecting duct aquaporin insertion",
      ],
      "Restoring circulating volume switches off the baroreceptor stimulus to vasopressin. Excretion of very dilute urine can then raise plasma sodium rapidly.",
    ],
    [
      "Sodium reaches 118 at hour nine. The patient has alcohol dependence and hypokalaemia. The water diuresis continues. The renal consultant agrees active relowering is required.",
      "Which pairing both arrests the water loss and replaces free water?",
      [
        "Desmopressin and IV glucose 5%",
        "Tolvaptan and IV glucose 5%",
        "Desmopressin and sodium chloride 3%",
        "Furosemide and sodium chloride 0.9%",
        "Fluid restriction and oral urea",
      ],
      "Desmopressin can stop aquaresis. Glucose 5% supplies electrolyte-free water to reverse excessive correction under frequent sodium and urine monitoring.",
    ],
  ),
  unitCase(
    "renal_hdu",
    "renal_dialysis",
    "Confusion during first dialysis",
    "First haemodialysis. Sudden headache, agitation and a seizure.",
    "Check the pre-dialysis urea and how quickly it has fallen.",
    [
      "First dialysis for advanced kidney failure. Urea falls from 66 to 28 mmol/L in two hours. During treatment she develops headache, agitation then a seizure. Glucose 6, Na 139, BP 148/80. Dialysis has been stopped and the emergency team are supporting her airway. CT excludes haemorrhage.",
      "Which mechanism most likely accounts for the neurological deterioration?",
      [
        "Delayed cerebral urea clearance drawing water into the brain",
        "Rapid loss of cerebral sodium during correction of chronic hyponatraemia",
        "Increased arterial CO₂ from excessive bicarbonate removal",
        "Reduced intracranial pressure from rapid ultrafiltration",
        "Cerebral vasoconstriction from an acute hypertensive surge",
      ],
      "In dialysis disequilibrium, plasma urea falls faster than brain urea. The transient gradient drives water into the brain. Acute neurological alternatives must also be evaluated.",
    ],
    [
      "Following recovery, ongoing clearance is required. There is no current indication for rapid potassium or fluid removal.",
      "Which initial prescription most directly reduces the chance of recurrence?",
      [
        "Short low-efficiency treatment with reduced blood flow",
        "Long high-efficiency treatment using a larger dialyser",
        "Increase blood flow while reducing ultrafiltration",
        "Repeat the same clearance with lower dialysate sodium",
        "Isolated ultrafiltration as the sole method of urea removal",
      ],
      "Limiting the initial rate and magnitude of urea removal reduces osmotic shifts. Isolated ultrafiltration removes fluid but provides inadequate solute clearance.",
    ],
  ),
];

export const coreCases = [
  clinicalCase(
    "sepsis_hypotension",
    "mau",
    "Rigors and hypotension",
    [
      "A 72-year-old with rigors has received antibiotics and initial crystalloid. MAP 54, lactate 5.2, cool limbs. LV outflow tract VTI rises from 14 to 17 cm during passive leg raise. No lung B-lines. ICU are attending.",
      "What does this change in VTI most directly indicate?",
      [
        "Stroke volume is likely to increase with a fluid challenge",
        "Systemic vascular resistance has increased by 21%",
        "Right atrial pressure is below 5 mmHg",
        "The patient has adequate tissue perfusion",
        "LV systolic dysfunction is the cause of shock",
      ],
      "VTI rises by 21% with a reversible preload challenge, supporting fluid responsiveness. This alone neither measures perfusion nor proves more fluid is safe.",
    ],
    [
      "After further reassessment and resuscitation, MAP is 67 on noradrenaline, lactate remains high. Urine contains nitrites. CT shows an obstructed dilated collecting system above a ureteric stone, with perinephric stranding.",
      "Which intervention most directly addresses the persisting source?",
      [
        "Urgent decompression by stent or nephrostomy",
        "Immediate ureteroscopic laser fragmentation",
        "Broaden antibiotics and repeat imaging in 24 hours",
        "Extracorporeal shock wave lithotripsy",
        "Bladder catheterisation and a trial of an alpha blocker",
      ],
      "An infected obstructed collecting system needs urgent drainage alongside antibiotics. Definitive stone treatment generally waits until sepsis has settled.",
    ],
  ),
  clinicalCase(
    "copd_hypercapnia",
    "respiratory",
    "Drowsy on oxygen",
    [
      "Severe COPD. On controlled oxygen after initial treatment, pH 7.24, PaCO₂ 10.2 kPa, bicarbonate 32 mmol/L. Three months ago pH 7.38, PaCO₂ 7.1 kPa. There is no vomiting or excess secretion burden.",
      "Which acid–base interpretation fits both samples?",
      [
        "Acute respiratory acidosis superimposed on chronic CO₂ retention",
        "Fully compensated chronic respiratory acidosis",
        "Acute respiratory acidosis without prior compensation",
        "Primary metabolic alkalosis with hypoventilation",
        "Primary metabolic acidosis with appropriate ventilation",
      ],
      "The previous raised CO₂ and near-normal pH indicate chronic compensation. The new acidaemia indicates additional acute ventilatory failure.",
    ],
    [
      "The nurse brings the one-hour NIV gas. pH 7.23, CO₂ 10.4, SpO₂ 90%. She remains alert. The mask seal is good, triggers are synchronised and tidal volumes low. IPAP 12, EPAP 5. ICU are reviewing alongside you.",
      "Which adjustment directly increases pressure support?",
      [
        "Increase IPAP alone",
        "Increase EPAP alone",
        "Raise IPAP and EPAP by equal amounts",
        "Increase oxygen flow alone",
        "Switch to CPAP at 12",
      ],
      "Pressure support is IPAP minus EPAP. Increasing IPAP alone widens the difference. Persistent acidosis warrants prompt reassessment of NIV effectiveness and escalation plans.",
    ],
    "urgent",
  ),
  clinicalCase(
    "nstemi",
    "cardiology",
    "Recurrent chest pressure",
    [
      "A 59-year-old with diabetes has recurrent chest pressure despite treatment. Troponin rises from 420 to 930 ng/L. Horizontal ST depression is maximal in V1–V3 with tall R waves and upright T waves.",
      "Which additional recording would best identify an acute occlusion hidden on this tracing?",
      [
        "V7–V9",
        "V3R–V4R",
        "High right parasternal V1–V2",
        "Lewis lead",
        "Inferior rhythm strip at double speed",
      ],
      "Anterior reciprocal depression with prominent R waves can reflect posterior infarction. Posterior leads directly sample that territory.",
    ],
    [
      "There is 1 mm elevation in two adjacent posterior leads with ongoing pain. The patient previously had an intracranial haemorrhage. The PCI centre can accept immediately.",
      "Which reperfusion strategy is most appropriate?",
      [
        "Immediate transfer for primary PCI",
        "Fibrinolysis followed by routine angiography",
        "Angiography within 24 hours on the NSTEMI list",
        "CT coronary angiography after pain settles",
        "Stress perfusion imaging before invasive angiography",
      ],
      "Posterior occlusion with ongoing symptoms needs emergency reperfusion. Prior intracranial haemorrhage is a contraindication to fibrinolysis.",
      [1],
    ],
    "urgent",
  ),
  clinicalCase(
    "aki_hyperkalaemia",
    "elderly",
    "Bradycardia and renal impairment",
    [
      "A patient taking ramipril and spironolactone starts trimethoprim. K 7.1 on repeat sampling, creatinine 284 from 92. The ECG shows broadening QRS complexes. Emergency treatment is under way.",
      "Which additional tubular action of trimethoprim contributes directly to the hyperkalaemia?",
      [
        "Blockade of epithelial sodium channels in the distal nephron",
        "Inhibition of the Na-K-2Cl cotransporter",
        "Inhibition of proximal carbonic anhydrase",
        "Antagonism at the mineralocorticoid receptor",
        "Inhibition of the thiazide-sensitive sodium chloride cotransporter",
      ],
      "Trimethoprim has an amiloride-like action at ENaC. Less lumen-negative potential reduces potassium secretion. Spironolactone acts at the mineralocorticoid receptor.",
    ],
    [
      "Recurrent severe hyperkalaemia despite medical therapy prompts urgent haemodialysis. Potassium is 4.3 immediately afterwards and 5.6 an hour later. A repeat peripheral sample confirms the rise. No ongoing tissue injury or haemolysis. The patient is still anuric.",
      "What most directly explains this early rebound?",
      [
        "Potassium movement from intracellular stores into plasma",
        "Continued distal sodium channel blockade from trimethoprim",
        "Increased tubular potassium reabsorption after ultrafiltration",
        "Delayed intracellular potassium uptake from insulin",
        "Enhanced sodium–potassium pump activity following correction of acidosis",
      ],
      "Dialysis clears plasma potassium faster than intracellular potassium equilibrates. Redistribution can raise plasma levels after dialysis, particularly after a large gradient. Repeat measurements matter even after initial normalisation.",
    ],
  ),
  clinicalCase(
    "delirium",
    "elderly",
    "Sudden agitation on the ward",
    [
      "An 86-year-old develops fluctuating confusion, fever, urinary retention and pain following a fall. Her daughter describes years of vivid formed visual hallucinations, dream enactment and marked fluctuations in alertness. She has a shuffling gait.",
      "Which background disorder most changes the risk of giving haloperidol?",
      [
        "Dementia with Lewy bodies",
        "Behavioural variant frontotemporal dementia",
        "Normal pressure hydrocephalus",
        "Subcortical vascular dementia",
        "Posterior cortical atrophy",
      ],
      "Formed visual hallucinations, fluctuations, REM sleep behaviour and parkinsonism suggest Lewy body disease, with particular sensitivity to dopamine antagonists.",
    ],
    [
      "Haloperidol was started yesterday before the history emerged. The night nurse reports that since yesterday she has become febrile to 40°C with generalised sustained rigidity, labile BP, reduced reflexes and CK 8,600. There is no clonus.",
      "Which additional diagnosis now needs urgent treatment?",
      [
        "Neuroleptic malignant syndrome",
        "Serotonin toxicity",
        "Antimuscarinic toxicity",
        "Malignant hyperthermia",
        "Acute dystonic reaction",
      ],
      "Dopamine blockade followed by hyperthermia, rigidity, autonomic instability and rhabdomyolysis suggests neuroleptic malignant syndrome. Stop the culprit and involve critical care urgently.",
    ],
    "ambiguous",
  ),
  clinicalCase(
    "ugi_bleed",
    "surgical",
    "Melaena and presyncope",
    [
      "A patient on warfarin for AF has continuing haematemesis, hypotension and a 47 g/L fall in haemoglobin. INR 3.6. Resuscitation and urgent endoscopy are being arranged.",
      "Which combination most rapidly reverses warfarin and sustains the reversal?",
      [
        "Four-factor prothrombin complex concentrate and IV vitamin K",
        "Fresh frozen plasma and oral vitamin K",
        "IV vitamin K alone",
        "Idarucizumab and IV vitamin K",
        "Andexanet alfa and plasma",
      ],
      "PCC rapidly replaces the deficient factors. IV vitamin K sustains reversal once those factors decay. Idarucizumab and andexanet target other anticoagulants.",
    ],
    [
      "Endoscopy finds a duodenal ulcer with a non-bleeding visible vessel. The endoscopist asks how you would classify the finding and what it implies.",
      "Which pairing is correct?",
      [
        "Forrest IIa — endoscopic haemostasis",
        "Forrest IIb — a clot requiring irrigation",
        "Forrest Ib — diffuse active oozing",
        "Forrest IIc — medical treatment alone",
        "Forrest III — low risk of rebleeding",
      ],
      "A non-bleeding visible vessel is Forrest IIa and remains high risk. A flat pigmented spot is IIc and a clean base is III.",
    ],
  ),
  clinicalCase(
    "pe_risk",
    "respiratory",
    "New hypoxia after surgery",
    [
      "Five days after laparotomy, a patient has pleuritic pain and a swollen calf. CTPA confirms pulmonary emboli, RV/LV ratio 1.3. Troponin elevated, HR 126, SpO₂ 89% on air, BP consistently 118/74.",
      "Which ESC risk stratum best describes this presentation?",
      [
        "Intermediate-high",
        "Intermediate-low",
        "High",
        "Low",
        "Unclassifiable without pulmonary artery pressure",
      ],
      "The clinical score is raised and both RV dysfunction and myocardial injury are present. High risk requires haemodynamic instability.",
    ],
    [
      "Therapeutic anticoagulation has begun. BP remains stable, lactate 1.6. The surgical wound is dry.",
      "What is the most appropriate strategy now?",
      [
        "Monitored care with a rescue reperfusion plan",
        "Immediate systemic thrombolysis",
        "Immediate surgical embolectomy",
        "Routine insertion of an IVC filter",
        "Primary catheter thrombolysis based on RV size alone",
      ],
      "Intermediate-high risk warrants monitoring for collapse. Routine reperfusion is not justified in a stable patient, particularly after recent surgery.",
    ],
    "urgent",
  ),
  clinicalCase(
    "end_of_life",
    "elderly",
    "A decision about ventilation",
    [
      "In England, a patient lacks capacity during pneumonia. A signed, witnessed advance decision explicitly refuses invasive ventilation in these circumstances even if life is at risk. It is valid, applicable and unrevoked. The family ask for intubation.",
      "What governs the decision on invasive ventilation?",
      [
        "The advance refusal is legally binding",
        "A majority decision by those close to the patient",
        "A new best-interests decision overrides the refusal",
        "The on-call consultant can override it for reversible illness",
        "A court order is required to honour the refusal",
      ],
      "A valid applicable advance decision refusing that treatment has the same effect as a capacitous refusal in England and Wales.",
    ],
    [
      "The document says nothing about other treatments. A separate DNACPR decision is recorded. The team are considering a time-limited trial of non-invasive ventilation.",
      "How should the team decide about NIV?",
      [
        "Assess clinical benefit and best interests specifically for NIV",
        "Treat DNACPR as an instruction against positive pressure",
        "Extend the advance refusal to every form of ventilation",
        "Require next-of-kin consent before offering NIV",
        "Offer NIV automatically because it was not refused",
      ],
      "Neither DNACPR nor a refusal limited to intubation settles the separate NIV decision. Consider benefit, burdens, known wishes and relevant consultees.",
    ],
    "urgent",
  ),
];

function single(
  id: string,
  locationId: LocationId,
  category: Encounter["category"],
  title: string,
  q: Question,
): Encounter {
  return { ...questionStep(q, "management"), id, locationId, category, title };
}

export const acuteCases = [
  single("acute_asthma", "ed_resus", "emergency", "Breathless and exhausted", [
    "A young adult with asthma is receiving continuous nebulised salbutamol. Peak flow rises from 24% to 67% predicted. Wheeze, work of breathing and hypoxaemia improve. BP and perfusion normal. Respiratory rate remains 34. Lactate has risen from 1.8 to 6.4 mmol/L, potassium has fallen to 3.0.",
    "Which mechanism best links the biochemical changes despite improving airflow?",
    [
      "Beta-2 stimulation increasing glycolysis and cellular potassium uptake",
      "Respiratory muscle fatigue causing CO₂ retention",
      "Mineralocorticoid deficiency causing renal potassium loss",
      "Respiratory acidosis increasing extracellular potassium",
      "Glucocorticoid inhibition of hepatic gluconeogenesis",
    ],
    "High beta-2 agonist exposure can raise lactate and shift potassium into cells. Resulting tachypnoea can be mistaken for worsening bronchospasm. Reassess perfusion and airflow before attributing the rise to drugs.",
  ]),
  single(
    "broad_complex_tachy",
    "cardiology",
    "emergency",
    "Broad complexes on telemetry",
    [
      "After a previous anterior MI, a patient develops regular broad-complex tachycardia at 172 with a pulse and BP 74/48. The team delivers urgent synchronised cardioversion. Reviewing the trace, you see an occasional narrow complex preceded by a sinus P wave.",
      "What best accounts for that isolated narrow beat?",
      [
        "Ventricular capture by a conducted sinus impulse",
        "Concealed retrograde conduction into the AV node",
        "Ventricular fusion with an ectopic impulse",
        "A blocked premature atrial contraction",
        "Intermittent pre-excitation via an accessory pathway",
      ],
      "A sinus impulse that fully depolarises the ventricles during VT produces a capture beat. A fusion beat instead has intermediate morphology.",
    ],
  ),
  single("dka", "mau", "urgent", "Vomiting and abdominal pain", [
    "A patient on dapagliflozin has been fasting. Glucose 11 mmol/L, pH 7.19, bicarbonate 10, blood ketones 6.2 and lactate 1.3. The drug is withheld. Fluids and potassium monitoring have started.",
    "Which strategy most directly suppresses ketogenesis while limiting hypoglycaemia?",
    [
      "Fixed-rate IV insulin with concurrent glucose infusion",
      "Variable-rate insulin titrated to glucose alone",
      "Glucose infusion without insulin",
      "Subcutaneous correction doses only if glucose exceeds 14",
      "Sodium bicarbonate in place of insulin",
    ],
    "SGLT2 inhibitors can cause DKA with modest glucose elevation. Insulin suppresses lipolysis and ketogenesis. Glucose allows insulin to continue safely as ketones clear.",
  ]),
  single(
    "stroke_mimic",
    "ed_resus",
    "urgent",
    "New weakness and speech difficulty",
    [
      "After correction of hypoglycaemia, severe aphasia and right hemiparesis persist. Last known well 11 hours ago. Head CT excludes haemorrhage. CTA shows a left M1 occlusion. Previously independent.",
      "Which result most strongly supports late-window thrombectomy assessment?",
      [
        "Small ischaemic core with a large region of delayed perfusion",
        "Matched large core and perfusion deficit",
        "Extensive established infarction with mass effect",
        "No residual tissue hypoperfusion",
        "Isolated chronic contralateral lacunes",
      ],
      "A small core and substantial salvageable penumbra support urgent late-window reperfusion assessment. Treatment selection depends on imaging, clinical status and specialist review.",
    ],
  ),
  single("icu_referral", "icu", "urgent", "An ICU referral", [
    "After major abdominal surgery a patient develops bilateral opacities and acute hypoxaemia unexplained by fluid overload. PaO₂ 9.6 kPa (72 mmHg) on FiO₂ 0.6 and PEEP 8 cmH₂O during invasive ventilation.",
    "Which Berlin oxygenation category applies?",
    [
      "Moderate ARDS",
      "Mild ARDS",
      "Severe ARDS",
      "Above the ARDS oxygenation threshold",
      "Cannot classify until PEEP reaches 10",
    ],
    "PaO₂/FiO₂ is 120 mmHg. At PEEP of at least 5, a ratio over 100 and up to 200 is moderate by Berlin criteria.",
  ]),
  single("neutropenic_sepsis", "mau", "emergency", "Fever after chemotherapy", [
    "A febrile neutropenic patient has paired central and peripheral cultures drawn simultaneously before antibiotics. Equal blood volumes. Both grow the same organism. The line bottle becomes positive at 8 hours, the peripheral bottle at 11 hours.",
    "Which interpretation is best supported?",
    [
      "Differential time to positivity favours a catheter source",
      "The peripheral result excludes a catheter source",
      "A five-hour difference is required",
      "Simultaneous collection makes the comparison invalid",
      "The earlier positive bottle is probably contaminated",
    ],
    "Growth at least two hours earlier from the line than a paired peripheral sample with the same organism supports a catheter-related bloodstream infection.",
  ]),
  single(
    "hyponatraemia_seizure",
    "ed_resus",
    "emergency",
    "Seizure after vomiting",
    [
      "Seizure with Na 112 mmol/L. Emergency treatment has started. A pretreatment sample shows measured plasma osmolality 239, urine osmolality 63, urine sodium 12. The patient drank eight litres of water during a race.",
      "Which process best fits this urine sample?",
      [
        "Excess water intake with suppressed vasopressin",
        "Persistent inappropriate antidiuresis",
        "Cortisol deficiency causing sustained vasopressin release",
        "Ongoing hypovolaemic antidiuresis",
        "Hyperglycaemia causing a translocational fall in sodium",
      ],
      "Urine osmolality below 100 indicates near-maximal dilution. Despite suppressed vasopressin, a large water load can exceed renal excretory capacity.",
    ],
  ),
  single("meningitis", "ed_resus", "urgent", "Fever and photophobia", [
    "A student is being treated for a second episode of invasive meningococcal disease. Immunoglobulins normal, spleen present. After recovery both CH50 and AH50 are undetectable, C3 and C4 normal.",
    "Which defect is most likely?",
    [
      "C8 deficiency",
      "C2 deficiency",
      "Factor D deficiency",
      "Properdin deficiency",
      "Mannose-binding lectin deficiency",
    ],
    "Loss of terminal complement activity affects both classical and alternative haemolytic assays. Recurrent Neisseria infection is characteristic.",
  ]),
  single("adrenal_crisis", "mau", "ambiguous", "Low BP on steroid treatment", [
    "An adult presents vomiting and hypotensive with a steroid emergency card. Treatment has begun. Old results taken before steroid replacement show ACTH markedly elevated and renin high, with undetectable aldosterone. Vitiligo is present.",
    "Which antibody best supports the likely aetiology?",
    [
      "21-hydroxylase",
      "TSH receptor",
      "Glutamic acid decarboxylase",
      "Intrinsic factor",
      "Tissue transglutaminase",
    ],
    "High ACTH and mineralocorticoid deficiency suggest primary adrenal failure. 21-hydroxylase antibodies support autoimmune adrenalitis.",
  ]),
  single(
    "acute_liver_failure",
    "surgical",
    "urgent",
    "Jaundice and new drowsiness",
    [
      "Acute liver failure in a 21-year-old. Bilirubin 430 µmol/L, ALP 52 U/L, AST 840, ALT 300, INR 4.2. Hb falling with reticulocytosis, negative direct antiglobulin test and undetectable haptoglobin. The transplant centre is involved.",
      "Which underlying disorder best fits?",
      [
        "Wilson disease",
        "Gilbert syndrome",
        "Hereditary haemochromatosis",
        "Primary biliary cholangitis",
        "Alpha-1 antitrypsin deficiency",
      ],
      "Coombs-negative haemolysis, a low ALP relative to bilirubin and AST predominance are important clues to fulminant Wilson disease.",
    ],
  ),
  single(
    "posterior_stemi",
    "cardiology",
    "emergency",
    "Persistent pain and ST depression",
    [
      "Anterior ST depression with dominant R waves prompts posterior leads. A 64-year-old with ongoing pain has no confounding bundle branch block.",
      "What minimum J-point elevation in two adjacent posterior leads V7–V9 meets the usual posterior infarction threshold at this age?",
      ["0.5 mm", "1.0 mm", "1.5 mm", "2.0 mm", "2.5 mm"],
      "Posterior potentials are attenuated by distance. The threshold is 0.5 mm in this age group. Integrate the findings with the presentation and seek urgent reperfusion assessment.",
    ],
  ),
  single(
    "wernicke_thiamine",
    "mau",
    "urgent",
    "Confusion during alcohol withdrawal",
    [
      "Glucose 2.6 is corrected immediately. Parenteral thiamine is given for confusion, ataxia and nystagmus. Improvement is limited. K remains low despite replacement and QTc is prolonged.",
      "Which deficiency can impair thiamine utilisation and make hypokalaemia refractory?",
      ["Magnesium", "Phosphate", "Selenium", "Copper", "Zinc"],
      "Magnesium supports thiamine-dependent metabolism. Deficiency also promotes renal potassium loss and can contribute to arrhythmias.",
    ],
  ),
  single("ttp_thrombotic", "mau", "urgent", "Confusion and low platelets", [
    "Hb 74 g/L, platelets 12, marked schistocytosis, LDH 1,500, normal PT and APTT. Urgent plasma exchange and immunosuppression are being arranged. A pretreatment ADAMTS13 sample has been sent.",
    "Which additional treatment directly prevents von Willebrand factor binding to platelet glycoprotein Ib in acquired TTP?",
    ["Caplacizumab", "Rituximab", "Eculizumab", "Eltrombopag", "Cangrelor"],
    "Caplacizumab targets the A1 domain of von Willebrand factor. Rituximab acts on CD20-positive B cells to suppress autoantibody production.",
  ]),
  single(
    "lithium_toxicity",
    "elderly",
    "urgent",
    "Coarse tremor and confusion",
    [
      "Following treatment for lithium toxicity a patient remains polyuric. Na 154, urine osmolality 135, glucose normal. Urine osmolality changes little after desmopressin.",
      "Which drug limits lithium entry into collecting duct principal cells?",
      [
        "Amiloride",
        "Bendroflumethiazide",
        "Furosemide",
        "Acetazolamide",
        "Spironolactone",
      ],
      "Lithium enters principal cells through ENaC, which amiloride blocks. Chronic exposure can cause nephrogenic diabetes insipidus.",
    ],
  ),
  single(
    "beta_blocker_overdose",
    "ed_resus",
    "emergency",
    "Collapse with a slow pulse",
    [
      "Severe bradycardia and hypotension follow an overdose. The patient has a seizure and QRS duration increases to 168 ms. Toxicology are assisting with resuscitation.",
      "Which beta blocker most characteristically produces this combination through CNS penetration and sodium-channel blockade?",
      ["Propranolol", "Atenolol", "Sotalol", "Bisoprolol", "Nadolol"],
      "Propranolol is highly lipophilic and can cause seizures and sodium-channel blockade. Sotalol is particularly associated with QT prolongation.",
    ],
  ),
  single(
    "phaeochromocytoma_crisis",
    "mau",
    "urgent",
    "Episodes of severe hypertension",
    [
      "Following stabilisation of a hypertensive crisis, tests confirm a catecholamine-secreting adrenal tumour. The endocrine team plans preoperative blockade.",
      "Which agent provides irreversible, non-selective alpha-adrenoceptor blockade?",
      [
        "Phenoxybenzamine",
        "Doxazosin",
        "Phentolamine",
        "Labetalol",
        "Prazosin",
      ],
      "Phenoxybenzamine irreversibly blocks alpha-1 and alpha-2 receptors. Phentolamine is reversible and doxazosin is alpha-1 selective.",
    ],
  ),
];
