import type { Encounter, TaskTemplate } from "./types";
import { clinicalCase, type Question } from "./clinical";

const cases: Record<string, [string, Question, Question]> = {
  occult_sepsis_adrenal_crisis: [
    "Hypotension after diarrhoea",
    [
      "A 68-year-old with diarrhoea takes prednisolone 15 mg daily for organising pneumonia. Missed four days. BP 82/48, Na 126, K 4.5, glucose 3.4, lactate 4.2. Sepsis treatment is underway.",
      "Which hormonal pattern best fits isolated glucocorticoid-induced HPA axis suppression before replacement?",
      [
        "Low cortisol, low ACTH, preserved aldosterone",
        "Low cortisol, high ACTH, low aldosterone",
        "Low cortisol, high ACTH, preserved aldosterone",
        "Low cortisol, low ACTH, low renin and low aldosterone",
        "High cortisol, low ACTH, high aldosterone",
      ],
      "Exogenous steroid suppresses hypothalamic and pituitary drive. Aldosterone secretion is largely preserved through the renin–angiotensin system.",
    ],
    [
      "After immediate parenteral hydrocortisone, glucose and crystalloid, BP improves. Vomiting persists. A cortisol sample was taken ten minutes after hydrocortisone was given and measures 1,150 nmol/L.",
      "How does this change the plan?",
      [
        "Continue parenteral stress cover because the sample includes the administered drug",
        "Stop hydrocortisone as the result excludes adrenal insufficiency",
        "Switch to maintenance oral prednisolone now",
        "Replace hydrocortisone with fludrocortisone",
        "Use an immediate short Synacthen test to decide the next dose",
      ],
      "Hydrocortisone is cortisol. A post-dose result cannot assess endogenous reserve. Ongoing vomiting and serious illness warrant continued parenteral cover.",
    ],
  ],
  silent_stemi_lbbb: [
    "Collapse with a broad QRS",
    [
      "A 76-year-old with known LBBB collapses with ongoing chest pain. QRS 164 ms. The ECG has no concordant ST changes. In V3 the S wave is 8 mm deep and the J point is elevated 3 mm.",
      "Which interpretation of the modified Sgarbossa criteria is correct?",
      [
        "Positive because the ST/S ratio is −0.375",
        "Negative because discordant elevation is below 5 mm",
        "Positive solely because QRS exceeds 150 ms",
        "Negative without concordant elevation",
        "Uninterpretable because the LBBB is old",
      ],
      "Discordant elevation of at least 1 mm and at least 25% of the preceding S depth meets the proportional criterion. This presentation warrants urgent reperfusion assessment.",
    ],
    [
      "Following emergency PCI he develops a stable regular broad-complex tachycardia at 168. Baseline LBBB complicates interpretation. You see intermittent complexes intermediate between baseline and tachycardia morphology.",
      "Which additional finding most strongly supports VT?",
      [
        "Independent P waves at 90 per minute",
        "One retrograde P wave per QRS",
        "A fixed RR interval",
        "An identical baseline and tachycardia axis",
        "A QRS duration of 160 ms",
      ],
      "AV dissociation with the ventricles faster than the atria and fusion beats strongly favours VT. A regular rhythm or a broad QRS alone is less discriminating.",
    ],
  ],
  hypercapnic_drowsiness_oxygen: [
    "Drowsiness on a reservoir mask",
    [
      "Severe COPD. Saturation rose from 80% to 99% on a reservoir mask. PaCO₂ rose from 7 to 11 kPa. Minute ventilation briefly dipped but is now near baseline.",
      "Which mechanism best explains sustained worsening of ventilation–perfusion matching?",
      [
        "Reversal of hypoxic pulmonary vasoconstriction",
        "Loss of central respiratory drive alone",
        "Haldane effect in systemic capillaries",
        "Increased pulmonary vascular resistance in poorly ventilated units",
        "Renal retention of bicarbonate",
      ],
      "Oxygen restores blood flow to poorly ventilated regions, worsening V/Q mismatch. The Haldane effect can add to hypercapnia through altered CO₂ carriage.",
    ],
    [
      "He is awake on bilevel NIV. After 48 hours he is off the mask, euvolaemic, eating and off diuretics. ABG now shows pH 7.52, PaCO₂ 5.4 kPa, bicarbonate 32 mmol/L. Before this admission PaCO₂ was 8.0 kPa and bicarbonate 33.",
      "Which mechanism best explains the current alkalaemia?",
      [
        "Persistence of renal bicarbonate retention after rapid CO₂ correction",
        "Primary hyperventilation causing acute respiratory alkalosis",
        "An increase in renal bicarbonate excretion in response to hypoxia",
        "Failure of ventilation causing acute respiratory acidosis",
        "Normal metabolic compensation for current CO₂ tension",
      ],
      "Renal adaptation to chronic hypercapnia takes time to reverse. Rapid correction of CO₂ can leave a transient post-hypercapnic metabolic alkalosis.",
    ],
  ],
  hyponatraemia_seizure_desmopressin: [
    "Seizure on the elderly ward",
    [
      "A patient on desmopressin for central diabetes insipidus has a seizure after excess water intake. Na 108, plasma osmolality 230, urine osmolality 610. The seizure has stopped. Hypertonic saline is being given under close monitoring.",
      "What is the initial sodium rise sought to reverse severe symptoms?",
      [
        "About 5 mmol/L",
        "About 1 mmol/L",
        "About 10 mmol/L",
        "To 125 mmol/L",
        "To 130 mmol/L",
      ],
      "A small prompt rise of about 5 mmol/L can reduce cerebral oedema. Reassess symptoms and sodium frequently and avoid exceeding correction limits.",
    ],
    [
      "The previous desmopressin dose wears off. Urine output rises to 700 mL/hour. Urine sodium 14, urine potassium 6, plasma sodium 114 mmol/L.",
      "Estimate electrolyte-free water clearance in mL/hour.",
      ["577", "123", "350", "700", "823"],
      "Clearance is urine flow × [1 − (urine Na + urine K)/plasma Na]. Here 700 × (1 − 20/114) is about 577 mL/hour. Rapid overcorrection is a real risk.",
    ],
  ],
  pe_shock_pregnancy_postpartum: [
    "Collapse after caesarean section",
    [
      "Five days after caesarean section a woman collapses with chest pain. BP 78/45, SpO₂ 84%. Echo shows marked acute RV dilatation and septal flattening. A mobile serpiginous mass crosses the tricuspid valve. LV small, no pericardial fluid.",
      "Which mechanism is driving the low systemic output?",
      [
        "Acute RV afterload rise with impaired LV filling",
        "Primary LV systolic failure from peripartum cardiomyopathy",
        "Pulmonary venous obstruction from mitral stenosis",
        "Isolated hypovolaemia reducing both ventricular volumes",
        "Diastolic collapse from tamponade",
      ],
      "A clot in transit with acute right heart strain suggests high-risk PE. RV pressure overload shifts the septum and limits LV preload. Immediate multidisciplinary reperfusion assessment is required.",
    ],
    [
      "She recovers after embolectomy and wishes to breastfeed. Renal function is normal. She wants oral anticoagulation with extensive safety data during lactation.",
      "Which oral agent is best established in this setting?",
      ["Warfarin", "Apixaban", "Edoxaban", "Dabigatran", "Rivaroxaban"],
      "Warfarin has extensive experience and negligible transfer into breast milk. Some direct agents have limited lactation data. LMWH is another established option if injections are acceptable.",
    ],
  ],
  digoxin_toxicity_hyperkalaemia: [
    "Vomiting and bradycardia",
    [
      "A patient taking digoxin develops AKI and vomiting. Pulse 38, K 6.7. The monitor then shows a regular broad-complex tachycardia with the frontal QRS axis alternating on successive beats.",
      "Which rhythm best fits this tracing?",
      [
        "Bidirectional VT",
        "Torsades de pointes",
        "Pre-excited atrial fibrillation",
        "Atrial flutter with fixed aberrancy",
        "Ventricular bigeminy with compensatory pauses",
      ],
      "Beat-to-beat alternation of the QRS axis in a regular tachycardia is characteristic of bidirectional VT, a rare sign of serious digoxin toxicity.",
    ],
    [
      "After digoxin-specific Fab, perfusion improves. Two hours later the routine total digoxin result is much higher than before treatment.",
      "Which finding is most useful in deciding whether toxicity persists?",
      [
        "Recurrent conduction disturbance with haemodynamic compromise",
        "The post-Fab total digoxin concentration",
        "The rise in total digoxin from baseline",
        "Persistent scooped ST segments alone",
        "The time since the last oral dose alone",
      ],
      "Routine assays measure bound as well as free digoxin. After Fab, use the clinical course, rhythm and potassium with toxicology advice. Rebound toxicity is possible in renal impairment.",
    ],
  ],
  neutropenic_sepsis_afebrile: [
    "Weakness after chemotherapy",
    [
      "Day nine after induction chemotherapy for AML. Temperature 36.4°C, neutrophils 0.1, BP 85/46. Immediate empirical antibiotics and resuscitation have started. The patient has diarrhoea and right iliac fossa pain.",
      "Which CT pattern most strongly supports neutropenic enterocolitis?",
      [
        "Circumferential caecal and ascending colon thickening with pericaecal stranding",
        "An isolated dilated appendix with an appendicolith",
        "A sigmoid transition point with a mesenteric whirl",
        "An isolated fluid-filled gallbladder with mural oedema",
        "Pancolonic dilatation without mural changes",
      ],
      "Typhlitis classically affects the caecum and right colon after intensive chemotherapy. Profound neutropenia may blunt fever and peritoneal signs.",
    ],
    [
      "The patient stabilises with medical treatment. A repeat CT is requested after sudden generalised pain. There has been no abdominal procedure.",
      "Which new feature most strongly indicates a need for immediate operative assessment?",
      [
        "Free intraperitoneal gas and generalised guarding",
        "Caecal wall thickness of 8 mm",
        "Mild ascites",
        "Persistent neutropenia at 48 hours",
        "Right paracolic fat stranding",
      ],
      "Free gas and peritonism suggest perforation. Isolated bowel thickening or persistent neutropenia alone would not establish the need for surgery.",
    ],
  ],
  aortic_dissection_mimic_stroke: [
    "A stroke call in CT",
    [
      "Sudden aphasia and right arm weakness followed abrupt interscapular pain. Right arm BP 208/98, left 154/84. A new early diastolic murmur is heard. Plain head CT shows no haemorrhage.",
      "Which additional imaging best addresses the immediate concern before thrombolysis?",
      [
        "CT angiography including the aorta, arch vessels and intracranial circulation",
        "CT cerebral perfusion alone",
        "MR diffusion-weighted brain imaging alone",
        "Carotid ultrasound alone",
        "CT pulmonary angiography timed for pulmonary arterial opacification",
      ],
      "Pain, asymmetric pulses or pressures and new aortic regurgitation raise concern for proximal dissection extending into the arch vessels. Thrombolysis could be catastrophic.",
    ],
    [
      "CT confirms ascending aortic dissection. The surgical team are mobilising. BP 204/102, pulse 114. There is no significant regurgitation, heart block or pump failure. Cerebral perfusion is being monitored.",
      "Which IV sequence best reduces aortic impulse while avoiding reflex tachycardia?",
      [
        "Esmolol then titrated nicardipine if needed",
        "Nitroprusside before heart rate control",
        "Hydralazine then a long-acting nitrate",
        "Nicardipine followed by dobutamine",
        "Glyceryl trinitrate alone",
      ],
      "Short-acting beta blockade limits heart rate and contractility. Add a titratable vasodilator if required while preserving perfusion. Isolated vasodilation can cause reflex tachycardia.",
    ],
  ],
  tumour_lysis_after_steroids: [
    "Abnormal bloods after steroids",
    [
      "A patient with bulky lymphoma develops oliguria after dexamethasone. K 6.7, phosphate 2.8, calcium 1.82 mmol/L, urate 980 µmol/L. Emergency potassium treatment is under way.",
      "Which reaction directly lowers the existing urate burden when rasburicase is used?",
      [
        "Oxidation of urate to more soluble allantoin",
        "Inhibition of xanthine oxidase",
        "Blockade of proximal tubular urate reabsorption",
        "Conversion of xanthine to hypoxanthine",
        "Inhibition of de novo purine synthesis",
      ],
      "Rasburicase is a urate oxidase. Allopurinol limits new urate production. Rasburicase is contraindicated in G6PD deficiency because of oxidative haemolysis and methaemoglobinaemia risk.",
    ],
    [
      "After rasburicase, a sample transported at room temperature for four hours shows undetectable urate. Creatinine and phosphate are still rising.",
      "Which pre-analytical problem could explain this result?",
      [
        "Continued urate breakdown in the sample",
        "Leakage of phosphate into the urate assay",
        "Reduced glomerular filtration of urate",
        "Precipitation of calcium oxalate in the tube",
        "In-vitro conversion of allantoin to urate",
      ],
      "Rasburicase remains active ex vivo. Follow the lab’s chilled collection and rapid transport protocol to avoid a spuriously low urate.",
    ],
  ],
  meningitis_with_anticoagulation: [
    "Headache on apixaban",
    [
      "A 72-year-old taking apixaban has fever, photophobia and neck stiffness. The first antibiotic dose and dexamethasone were given promptly. LP is deferred. Last apixaban dose two hours ago. PT and APTT normal.",
      "Which test best quantifies residual apixaban activity?",
      [
        "Apixaban-calibrated chromogenic anti-Xa assay",
        "Dilute thrombin time",
        "Ecarin clotting time",
        "Thrombin time",
        "INR using a sensitive reagent",
      ],
      "Normal routine clotting times do not exclude significant apixaban levels. Drug-calibrated anti-Xa measures exposure. Procedural timing needs specialist assessment.",
    ],
    [
      "The drug chart shows ceftriaxone alone. The patient is on long-term prednisolone. A blood culture from earlier today flags small Gram-positive rods.",
      "Which addition most directly addresses this gap in cover in the absence of allergy?",
      [
        "IV amoxicillin",
        "IV aciclovir",
        "IV metronidazole",
        "IV cefotaxime",
        "IV aztreonam",
      ],
      "Listeria is a Gram-positive rod with intrinsic resistance to cephalosporins. Older and immunosuppressed patients need empirical Listeria cover from presentation.",
    ],
  ],
  sickle_chest_pain_hidden_acs: [
    "Hypoxia during a pain crisis",
    [
      "An adult with HbSS is receiving morphine for rib pain. SpO₂ falls to 89%, RR 30, temperature 38.2°C. PaCO₂ 4.1 kPa. Yesterday’s chest film was clear.",
      "Which new finding fulfils the radiographic component of acute chest syndrome?",
      [
        "New segmental consolidation distinct from atelectasis",
        "Small isolated pleural effusion",
        "Unchanged bibasal linear scarring",
        "Cardiomegaly without infiltrates",
        "An elevated unilateral hemidiaphragm",
      ],
      "A new pulmonary infiltrate with respiratory symptoms or fever supports acute chest syndrome. Changes can lag behind symptoms. Infection can precipitate the syndrome.",
    ],
    [
      "Despite oxygen, antimicrobials and supportive care, infiltrates become multilobar and hypoxaemia worsens. Hb is 106 g/L. Haematology and ICU are present.",
      "Which transfusion approach most directly reduces HbS while limiting a further rise in viscosity?",
      [
        "Urgent red cell exchange",
        "Simple transfusion to Hb 130 g/L",
        "Simple transfusion to Hb 150 g/L",
        "Therapeutic plasma exchange",
        "Isolated venesection without replacement",
      ],
      "Exchange removes sickled cells while replacing them with donor cells. Severe progressive disease and a relatively high starting haemoglobin favour exchange.",
    ],
  ],
  thyroid_storm_af: [
    "Fever and rapid AF",
    [
      "A patient with untreated Graves’ disease has fever, delirium, rapid AF and diarrhoea. ICU and endocrinology are treating thyroid storm. A thionamide and inorganic iodide are planned using a sequential blockade regimen.",
      "Why is the thionamide given first in this regimen?",
      [
        "To inhibit organification before supplying additional iodine",
        "To prevent iodine from binding circulating T4",
        "To increase the clearance of thyroid-binding globulin",
        "To antagonise the TSH receptor directly",
        "To accelerate thyroidal release of stored hormone",
      ],
      "Thionamides inhibit thyroid peroxidase. Giving them first limits new synthesis from the subsequent iodide load, which acutely suppresses hormone release.",
    ],
    [
      "Despite treatment, circulating hormone levels remain high. Cholestyramine is added as an adjunct.",
      "Which mechanism explains its effect?",
      [
        "Interruption of enterohepatic recycling of thyroid hormones",
        "Inhibition of type 1 deiodinase",
        "Inhibition of thyroid peroxidase",
        "Inhibition of iodide entry into the follicular cell",
        "Displacement of T4 from plasma proteins",
      ],
      "The resin binds thyroid hormones in the gut and increases faecal loss. It can also bind other medicines, so administration times matter.",
    ],
  ],
  metformin_lactic_acidosis_aki: [
    "Acidosis with normal ketones",
    [
      "A patient taking metformin has four days of diarrhoea and anuric AKI. Arterial pH 6.99, bicarbonate 5, PaCO₂ 2.8 kPa (21 mmHg). Na 141, Cl 102, lactate 22, ketones 0.4 mmol/L. Albumin normal.",
      "Which acid–base interpretation best fits the sample?",
      [
        "High anion gap metabolic acidosis with additional respiratory acidosis",
        "High anion gap metabolic acidosis with appropriate compensation",
        "High anion gap metabolic acidosis with respiratory alkalosis",
        "Isolated normal anion gap acidosis",
        "Primary respiratory acidosis with renal compensation",
      ],
      "Anion gap is 34. Expected PaCO₂ for bicarbonate 5 is about 15.5 ± 2 mmHg. A measured 21 signals inadequate compensation despite the low absolute CO₂.",
    ],
    [
      "Urgent intermittent haemodialysis for metformin-associated lactic acidosis has begun. Circulation has recovered. There is no other current dialysis indication.",
      "Which biochemical pair meets both EXTRIP cessation targets for metformin removal?",
      [
        "Lactate 2.6 mmol/L and pH 7.38",
        "Lactate 3.8 mmol/L and pH 7.39",
        "Lactate 2.5 mmol/L and pH 7.29",
        "Lactate 5.0 mmol/L and pH 7.41",
        "Lactate 1.9 mmol/L and pH 7.32",
      ],
      "The targets are lactate below 3 mmol/L and pH above 7.35. Monitor for rebound due to redistribution after stopping treatment.",
    ],
  ],
};

const scenarios = [
  {
    id: "occult_sepsis_adrenal_crisis",
    locationId: "mau",
    category: "emergency",
    initialBleep: {
      message:
        "Please review low BP, probably dry. Nurse worried as patient looks grey.",
      sender: "MAU FY1",
      claimedUrgency: "Can you review when free?",
      trueUrgency: "critical",
      timeToDeterioration: 20,
    },
  },
  {
    id: "silent_stemi_lbbb",
    locationId: "ed_resus",
    category: "emergency",
    initialBleep: {
      message:
        "Older patient in resus after collapse, troponin sent. ECG looks like old LBBB. ED asking med reg to accept.",
      sender: "ED SHO",
      claimedUrgency: "Admission decision",
      trueUrgency: "critical",
      timeToDeterioration: 15,
    },
  },
  {
    id: "hypercapnic_drowsiness_oxygen",
    locationId: "respiratory",
    category: "urgent",
    initialBleep: {
      message:
        "COPD patient drowsy. Sats finally 99% on non-rebreathe. Can you prescribe something for agitation?",
      sender: "Respiratory ward nurse",
      claimedUrgency: "Medication request",
      trueUrgency: "high",
      timeToDeterioration: 30,
    },
  },
  {
    id: "hyponatraemia_seizure_desmopressin",
    locationId: "elderly",
    category: "emergency",
    initialBleep: {
      message:
        "Patient had a short seizure, now confused. Sodium was low earlier. Ward very short staffed.",
      sender: "Elderly care FY1",
      claimedUrgency: "Urgent review",
      trueUrgency: "critical",
      timeToDeterioration: 25,
    },
  },
  {
    id: "pe_shock_pregnancy_postpartum",
    locationId: "surgical",
    category: "emergency",
    initialBleep: {
      message:
        "Post-op patient breathless and anxious. Surgical team in theatre. Can med reg review?",
      sender: "Surgical ward nurse",
      claimedUrgency: "Urgent review",
      trueUrgency: "critical",
      timeToDeterioration: 10,
    },
  },
  {
    id: "digoxin_toxicity_hyperkalaemia",
    locationId: "cardiology",
    category: "urgent",
    initialBleep: {
      message:
        "AF patient vomiting, pulse 38. Cardiology bed but no cardiology reg on site.",
      sender: "Cardiology ward FY1",
      claimedUrgency: "Urgent ECG review",
      trueUrgency: "high",
      timeToDeterioration: 35,
    },
  },
  {
    id: "neutropenic_sepsis_afebrile",
    locationId: "ed_resus",
    category: "emergency",
    initialBleep: {
      message:
        "Chemo patient generally weak, not septic as temp normal. ED wants medics to clerk.",
      sender: "ED coordinator",
      claimedUrgency: "Routine clerking",
      trueUrgency: "critical",
      timeToDeterioration: 20,
    },
  },
  {
    id: "aortic_dissection_mimic_stroke",
    locationId: "radiology",
    category: "emergency",
    initialBleep: {
      message:
        "Stroke thrombolysis query in CT. BP very high, radiology asking if safe to proceed.",
      sender: "Stroke nurse",
      claimedUrgency: "Immediate decision",
      trueUrgency: "critical",
      timeToDeterioration: 15,
    },
  },
  {
    id: "tumour_lysis_after_steroids",
    locationId: "pharmacy",
    category: "urgent",
    initialBleep: {
      message:
        "New lymphoma patient has abnormal bloods after steroids. Pharmacy asking if allopurinol is enough.",
      sender: "On-call pharmacist",
      claimedUrgency: "Prescription query",
      trueUrgency: "high",
      timeToDeterioration: 40,
    },
  },
  {
    id: "meningitis_with_anticoagulation",
    locationId: "mau",
    category: "emergency",
    initialBleep: {
      message:
        "Confused patient with headache, on apixaban. FY1 asking whether LP can wait until morning.",
      sender: "MAU nurse-in-charge",
      claimedUrgency: "Procedure planning",
      trueUrgency: "critical",
      timeToDeterioration: 30,
    },
  },
  {
    id: "sickle_chest_pain_hidden_acs",
    locationId: "mau",
    category: "urgent",
    initialBleep: {
      message:
        "Sickle patient still in pain despite morphine. Sats a bit lower. Can you prescribe more analgesia?",
      sender: "MAU nurse",
      claimedUrgency: "Analgesia review",
      trueUrgency: "high",
      timeToDeterioration: 45,
    },
  },
  {
    id: "thyroid_storm_af",
    locationId: "cardiology",
    category: "emergency",
    initialBleep: {
      message:
        "AF patient rate 160, not responding to bisoprolol. Temp 38.8. Cardiology asking for medical opinion.",
      sender: "Cardiology FY1",
      claimedUrgency: "Senior opinion",
      trueUrgency: "critical",
      timeToDeterioration: 20,
    },
  },
  {
    id: "metformin_lactic_acidosis_aki",
    locationId: "icu",
    category: "emergency",
    initialBleep: {
      message:
        "T2DM patient acidotic but ketones normal. ED asking if suitable for MAU.",
      sender: "ED FY2",
      claimedUrgency: "Admission destination advice",
      trueUrgency: "critical",
      timeToDeterioration: 20,
    },
  },
] as const;
export const scenarioPackEncounters: Encounter[] = scenarios.map((s) => {
  const [title, first, last] = cases[s.id];
  return clinicalCase(s.id, s.locationId, title, first, last, s.category);
});
function ignoredConsequence(trueUrgency: TaskTemplate["trueUrgency"]) {
  if (trueUrgency === "critical")
    return { patientSafety: -24, dangerousDelays: 1, datix: 1 };
  if (trueUrgency === "high") return { patientSafety: -16, dangerousDelays: 1 };
  return { patientSafety: -8, reputation: -2 };
}

function weightFor(trueUrgency: TaskTemplate["trueUrgency"]) {
  if (trueUrgency === "critical") return 11;
  if (trueUrgency === "high") return 9;
  if (trueUrgency === "medium") return 7;
  return 4;
}

export const scenarioPackTasks: TaskTemplate[] = scenarios.map((scenario) => ({
  id: `pack_${scenario.id}`,
  locationId: scenario.locationId,
  message: scenario.initialBleep.message,
  sender: scenario.initialBleep.sender,
  source: "pager",
  claimedUrgency: scenario.initialBleep.claimedUrgency,
  trueUrgency: scenario.initialBleep.trueUrgency,
  category: scenario.category,
  encounterId: scenario.id,
  timeToDeterioration: scenario.initialBleep.timeToDeterioration,
  weight: weightFor(scenario.initialBleep.trueUrgency),
  vague: false,
  regSense: false,
  revealAtIntel2: cases[scenario.id][1][0],
  ignored: ignoredConsequence(scenario.initialBleep.trueUrgency),
  handledWell: {
    score: scenario.initialBleep.trueUrgency === "critical" ? 70 : 55,
    clinicalConfidence: 2,
  },
}));
