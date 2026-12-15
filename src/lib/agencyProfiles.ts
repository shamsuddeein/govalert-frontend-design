/**
 * Plain, specific descriptions for Nigerian agencies and institutions in the
 * RecruitmentAlert directory. Used whenever an agency row in the database has
 * an empty or generic boilerplate description; custom descriptions written in
 * Admin always take precedence.
 */

const AGENCY_PROFILES: Record<string, string> = {
  // Armed Forces & Security
  army: "Nigeria's land force. Recruits Direct Short Service officers, Regular Combatants, and Regular Recruits (tradesmen and non-tradesmen).",
  navy: "Protects Nigeria's territorial waters and maritime borders. Recruits Basic Training School ratings and Direct Short Service Commission officers.",
  naf: "The air branch of the Nigerian Armed Forces. Recruits airmen and airwomen (BMTC) as well as Direct Short Service officers across engineering, medical, and flying trades.",
  nda: "Nigeria's military university in Kaduna for training regular combatant officers. Recruits cadets into its Regular Course and occasionally hires civilian academic and administrative staff.",
  dss: "Nigeria's domestic intelligence and internal security service. Handles recruitment strictly through official federal announcements and rarely runs open public portals.",
  npf: "Nigeria's national police force, operating across all 36 states and the FCT. Recruits Police Constables and Specialist officers jointly with the Police Service Commission.",
  psc: "Oversees appointment, promotion, and discipline of Nigeria Police Force officers (excluding the Inspector-General). Publishes constable and specialist recruitment exercises alongside the NPF.",
  efcc: "Investigates and prosecutes financial crimes, fraud, and money laundering. Recruits Detective Assistants, Detective Inspectors, and Detective Superintendents.",
  icpc: "Investigates and prosecutes corruption and abuse of office across public institutions. Hires investigators, legal officers, and administrative staff when federal slots open.",
  ndlea: "Enforces Nigeria's drug laws and combats narcotics trafficking. Recruits Narcotic Assistants and Superintendent Cadre officers nationwide.",
  frsc: "Manages road safety, traffic enforcement, and driver licensing on Nigerian highways. Recruits Road Marshal Assistants, Marshal Inspectors, and Officer Cadres.",
  cdcfib: "Joint recruitment board for NIS, NSCDC, NCoS, and the Federal Fire Service. Runs centralized federal recruitment exercises for all four interior paramilitary services.",
  nis: "Manages Nigeria's border control, passports, and immigration compliance. Recruits Immigration Assistants, Inspectors, and Assistant Superintendents through CDCFIB.",
  nscdc: "Protects critical public infrastructure, pipelines, and civil safety. Recruits Corps Assistants, Inspectors, and Superintendent Cadres through CDCFIB.",
  ncos: "Manages Nigeria's custodial centres and inmate rehabilitation programmes. Recruits Correctional Assistants, Inspectors, and Superintendent Cadres through CDCFIB.",
  ffs: "Handles federal fire prevention, inspection, and emergency rescue. Recruits firefighters, drivers, nurses, and officer cadres through CDCFIB.",
  ncs: "Collects import/export duties and polices Nigeria's land and sea borders. Recruits Customs Assistants, Inspectors, and Superintendent Cadres.",

  // Federal Ministries & Civil Service
  fcsc: "Handles recruitment, promotion, and discipline across core Federal Ministries. Publishes vacancies for administrative, engineering, medical, legal, and technical officer grades.",
  fmard: "Oversees Nigeria's agriculture, livestock, and food security programmes. Recruits agricultural officers, veterinary staff, and administrative personnel mainly through FCSC.",
  fmd: "Supervises Nigeria's defence policy and civilian staff supporting the armed forces. Civilian roles are advertised through FCSC and official ministry notices.",
  fmenv: "Manages environmental protection, forestry, and climate policy in Nigeria. Recruits environmental health, forestry, and scientific officers through FCSC and parastatal boards.",
  fmf: "Oversees federal fiscal policy, budgets, and public finance. Recruits accountants, economists, and administrative officers primarily through FCSC.",
  fmi: "Supervises Nigeria's internal affairs, citizenship, and paramilitary boards (CDCFIB). Recruits civilian ministry staff through FCSC and uniformed services via CDCFIB.",
  fmj: "Federal ministry headed by the Attorney-General of the Federation. Recruits State Counsel and legal officers for federal prosecution and advisory work.",
  fmoe: "Sets national education policy and runs Federal Unity Colleges across Nigeria. Recruits education officers and teachers for federal schools through FCSC.",
  fmoh: "Coordinates Nigeria's public health policy and federal tertiary hospitals. Recruits medical, nursing, pharmacy, and public health staff through FCSC and individual hospital boards.",
  fmw: "Plans, builds, and maintains federal highways and bridges across Nigeria. Recruits civil engineers, surveyors, and technical officers through FCSC.",

  // Finance, Revenue, Energy & Infrastructure
  cbn: "Nigeria's central bank and banking regulator. Periodically recruits graduates and experienced specialists across economics, banking supervision, IT, and risk management.",
  nrs: "Nigeria's federal tax authority (transitioned from the former Federal Inland Revenue Service, FIRS). Recruits tax officers, auditors, accountants, lawyers, and IT specialists.",
  firs: "Former name of Nigeria's federal tax authority, now transitioned to Nigeria Revenue Service (NRS). Check NRS notices for current federal tax recruitment.",
  credicorp: "Federal consumer credit institution expanding access to affordable credit for working Nigerians. Hires finance, credit risk, product, and operations specialists.",
  nnpc: "Nigeria's national energy company covering upstream, gas, refining, and retail operations. Recruits Graduate Trainees and Experienced Hires strictly through its official careers portal.",
  nuprc: "Regulates Nigeria's upstream oil and gas exploration and production. Hires petroleum engineers, geoscientists, commercial analysts, and regulatory officers.",
  nmdpra: "Regulates Nigeria's midstream and downstream petroleum and gas operations. Recruits engineering, safety, compliance, and finance staff.",
  npa: "Manages Nigeria's seaports including Apapa, Tin Can Island, Onne, Port Harcourt, and Calabar. Recruits marine officers, engineers, and port administration staff.",
  nimasa: "Regulates maritime safety, shipping, and cabotage in Nigerian waters. Hires maritime inspectors, marine engineers, legal officers, and administrative staff.",
  ncaa: "Regulates civil aviation safety and airworthiness in Nigeria. Recruits aviation safety inspectors, airworthiness engineers, and regulatory specialists.",
  nrc: "Operates Nigeria's national rail passenger and freight network. Recruits railway engineers, locomotive technicians, station staff, and administrative officers.",

  // Identity, Elections, Telecoms, Tech, Health & Regulation
  nimc: "Runs Nigeria's National Identification Number (NIN) database and identity verification system. Hires enrolment officers, software engineers, database administrators, and support staff.",
  inec: "Conducts federal and state elections across Nigeria. Hires permanent electoral officers occasionally and recruits large cohorts of ad-hoc election staff before polls.",
  npc: "Responsible for Nigeria's population census and vital civil registration (births and deaths). Recruits ad-hoc census enumerators and permanent statisticians.",
  ncc: "Regulates Nigeria's telecommunications industry and spectrum licensing. Recruits telecoms engineers, policy analysts, legal officers, and consumer affairs staff.",
  nitda: "Develops Nigeria's national IT policy, digital skills programmes, and data standards. Hires software engineers, cybersecurity analysts, and programme officers.",
  nafdac: "Regulates food, drugs, cosmetics, medical devices, and packaged water in Nigeria. Recruits regulatory officers, pharmacists, food scientists, and laboratory analysts.",
  nhia: "Administers Nigeria's national health insurance framework and HMO regulation. Hires health financing officers, actuaries, medical reviewers, and administrative staff.",

  // Judiciary
  scn: "Nigeria's highest court of appeal, sitting in Abuja. Recruits legal researchers, court registrars, judicial assistants, and administrative staff.",
  njc: "Oversees judicial appointments and discipline across federal and state superior courts. Occasionally recruits legal, administrative, and ICT staff for its Abuja secretariat.",
  "bauchi-jsc": "Handles appointment, promotion, and discipline of judicial staff in Bauchi State. Recruits magistrates, Sharia court judges, court registrars, and support staff.",

  // Education Boards & Institutions
  jamb: "Conducts the UTME and coordinates admissions into Nigerian tertiary institutions. Recruits ICT specialists, examination officers, and administrative staff.",
  nuc: "Regulates and accredits universities across Nigeria. Recruits academic planners, accreditation officers, and administrative staff.",
  nbte: "Regulates polytechnics, monotechnics, and technical colleges across Nigeria. Recruits technical education officers and administrative staff.",
  trcn: "Registers and licenses professional teachers across Nigeria. Recruits education officers, monitoring staff, and administrative personnel.",
  ubec: "Coordinates funding and standards for basic primary and junior secondary education in Nigeria. Hires education planners, engineers, and monitoring officers.",
  unizik: "Federal university located in Awka, Anambra State. Recruits academic staff (Graduate Assistant to Professor) and non-teaching administrative, technical, and clinical staff.",
  fuhso: "Federal medical and health sciences university located in Otukpo, Benue State. Recruits academic lecturers across medical sciences and non-teaching university units.",
  fuek: "Federal teacher-training university located in Kontagora, Niger State. Recruits academic lecturers (CONUASS) and non-teaching staff across registry, ICT, health, and works.",
  fpe: "Federal polytechnic located in Ede, Osun State. Recruits lecturers, technologists, instructors, and non-teaching registry, bursary, and works staff.",
  asceta: "Abia State government technical college of education in Arochukwu. Recruits lecturers, instructors, librarians, and non-teaching support staff.",
  ogunteach: "Ogun State teaching fellowship programme placing qualified teachers into public primary, secondary, and technical schools across Ogun State.",

  // Teaching & Specialist Hospitals
  uduth: "Federal teaching hospital located in Sokoto State. Recruits resident doctors, medical officers, nurses, pharmacists, radiographers, and allied health staff.",
  noh: "National Orthopaedic Hospital, Igbobi, Lagos. Federal specialist centre for orthopaedics and trauma recruiting resident doctors, medical officers, nurses, and clinical tutors.",
  adsphcda: "Adamawa State Primary Health Care Development Agency. Coordinates primary health centres across Adamawa State and recruits nurses, midwives, CHEWs, and community health staff.",

  // Private Institutions & Employers (clearly marked as non-government)
  "fortune-university": "Private university located in Igbotako, Ondo State (not a government agency). Recruits academic lecturers and university administrative staff.",
  "claretian-university": "Private Catholic university located in Nekede, Imo State (not a government agency). Recruits academic faculty and non-teaching university staff.",
  "claretian-university-of-nigeria": "Private Catholic university located in Nekede, Imo State (not a government agency). Recruits academic faculty and non-teaching university staff.",
  "nigerian-breweries": "Private brewing company in Nigeria (not a government agency). Runs graduate trainee programmes and hires experienced specialists through its own careers site.",
  nb: "Private brewing company in Nigeria (not a government agency). Runs graduate trainee programmes and hires experienced specialists through its own careers site.",
};

const TEMPLATED_DESC_PATTERNS = [
  /^official nigerian government institution\.?$/i,
  /this page carries its official portal address/i,
  /^the .+ is a nigerian .+ institution\.?\s*$/i,
  /avoid fraudulent look-alike sites/i,
  /^official portal and recruitment status for /i,
  /^nigerian (?:federal|state|government) (?:agency|ministry|institution|parastatal)\.?$/i,
];

function normalizeKey(value?: string | null): string {
  return String(value || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function isTemplatedAgencyDescription(desc?: string | null): boolean {
  const clean = String(desc || "").trim();
  if (clean.length < 24) return true;
  return TEMPLATED_DESC_PATTERNS.some((re) => re.test(clean));
}

export function getAgencyProfileDescription(input: {
  slug?: string | null;
  acronym?: string | null;
  name?: string | null;
  category?: string | null;
  description?: string | null;
  portalHost?: string | null;
}): string {
  const dbDesc = String(input.description || "").trim();
  if (dbDesc && !isTemplatedAgencyDescription(dbDesc)) {
    return dbDesc;
  }

  const candidates = [
    normalizeKey(input.slug),
    normalizeKey(input.acronym),
    normalizeKey(input.name),
  ].filter(Boolean);

  for (const key of candidates) {
    if (AGENCY_PROFILES[key]) return AGENCY_PROFILES[key];
  }

  const name = String(input.name || input.acronym || "This organisation").trim();
  const cat = String(input.category || "").trim();
  const host = String(input.portalHost || "").trim();
  if (host) {
    return `${name}${cat ? ` (${cat})` : ""}. Official recruitment announcements are published on ${host}.`;
  }
  return `${name}${cat ? ` (${cat})` : ""}. Open vacancies and closing dates are listed here when announced.`;
}
