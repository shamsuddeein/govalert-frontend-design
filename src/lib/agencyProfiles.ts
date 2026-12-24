/**
 * Plain, human descriptions for Nigerian agencies, universities, and employers
 * in the RecruitmentAlert directory — two short lines each: what the work
 * actually is, and who should watch the page.
 *
 * Used whenever an agency row in the database has an empty, placeholder, or
 * generic boilerplate description. Custom hand-written descriptions in Admin
 * always take precedence.
 */

const AGENCY_PROFILES: Record<string, string> = {
  // Armed Forces & Security
  army: "Nigeria's land force. Recruits Direct Short Service officers, Regular Combatants, and Regular Recruits (tradesmen and non-tradesmen).",
  navy: "Protects Nigeria's waters and coastline. Recruits Basic Training School ratings and Direct Short Service Commission officers.",
  naf: "The air branch of the Nigerian Armed Forces. Recruits airmen and airwomen (BMTC) and Direct Short Service officers across engineering, medical and flying trades.",
  nda: "Trains officers for the Nigerian military in Kaduna. Recruits cadets into its Regular Course and occasionally hires civilian lecturers and admin staff.",
  dss: "Nigeria's domestic intelligence and internal security service. Rarely runs open public portals; watch out for fake DSS adverts online.",
  npf: "Nigeria's police force across all 36 states and the FCT. Recruits Police Constables and Specialist officers jointly with the Police Service Commission.",
  psc: "Handles appointment, promotion and discipline of Nigeria Police Force officers (excluding the Inspector-General). Publishes constable and specialist recruitment exercises alongside the NPF.",
  efcc: "Investigates and prosecutes financial crimes, fraud and money laundering. Recruits Detective Assistants, Detective Inspectors and Detective Superintendents.",
  icpc: "Investigates and prosecutes corruption and abuse of office in public institutions. Hires investigators, legal officers and admin staff when federal slots open.",
  ndlea: "Enforces Nigeria's drug laws and fights narcotics trafficking. Recruits Narcotic Assistants and Superintendent Cadre officers nationwide.",
  frsc: "In charge of road safety and driver's licences on Nigerian highways. Recruits Road Marshal Assistants, Marshal Inspectors and officer cadres.",
  cdcfib: "Joint recruitment board for NIS, NSCDC, NCoS and the Federal Fire Service. Runs recruitment for all four interior paramilitary services.",
  nis: "Handles Nigeria's border control, passports and immigration checks. Recruits Immigration Assistants, Inspectors and Assistant Superintendents through CDCFIB.",
  nscdc: "Protects public buildings, pipelines and civil safety. Recruits Corps Assistants, Inspectors and Superintendent Cadres through CDCFIB.",
  ncos: "Runs Nigeria's custodial centres and inmate rehabilitation. Recruits Correctional Assistants, Inspectors and Superintendent Cadres through CDCFIB.",
  ffs: "Handles federal fire prevention, inspection and emergency rescue. Recruits firefighters, drivers, nurses and officer cadres through CDCFIB.",
  ncs: "Customs officers check goods coming into and leaving Nigeria, collect duty at borders and ports, and stop smuggling. Follow if you want officer or support work (ICT, accounts, driving).",

  // Federal Ministries & Civil Service
  fcsc: "FCSC recruits staff into federal ministries. Big federal recruitment usually starts here. Many fake 'FCSC portal' links circulate on WhatsApp, only trust a link checked on an official site.",
  fmard: "Runs federal agriculture, livestock and food programmes. Recruits agricultural officers, veterinary staff and admin officers mainly through FCSC.",
  fmd: "Handles federal defence policy and civilian staff supporting the armed forces. Civilian roles are advertised through FCSC and official ministry notices.",
  fmenv: "Handles environmental protection, forestry and climate policy in Nigeria. Recruits environmental health, forestry and scientific officers through FCSC and agency boards.",
  fmf: "Handles federal budgets, tax policy and public finance. Recruits accountants, economists and admin officers mainly through FCSC.",
  fmi: "Supervises internal affairs, citizenship and paramilitary boards (CDCFIB). Recruits civilian ministry staff through FCSC and uniformed services via CDCFIB.",
  fmj: "Federal ministry headed by the Attorney-General of the Federation. Recruits State Counsel and legal officers for federal prosecution and legal work.",
  fmoe: "Sets national education policy and runs Federal Unity Colleges across Nigeria. Recruits education officers and teachers for federal schools through FCSC.",
  fmoh: "Makes national health policy. Most health workers are hired by federal hospitals and agencies under it, follow those pages too.",
  fmw: "Plans, builds and maintains federal roads and bridges across Nigeria. Recruits civil engineers, surveyors and technical officers through FCSC.",

  // Finance, Revenue, Energy & Infrastructure
  cbn: "CBN controls Nigeria's money policy and supervises banks. Openings are rare, so fake CBN adverts are common. Be extra careful.",
  nrs: "Nigeria's federal tax agency (transitioned from the former Federal Inland Revenue Service, FIRS). Recruits tax officers, auditors, accountants, lawyers and IT staff.",
  firs: "Former name of Nigeria's federal tax agency, now transitioned to Nigeria Revenue Service (NRS). Check NRS notices for current federal tax recruitment.",
  credicorp: "Federal consumer credit body expanding access to credit for working Nigerians. Hires finance, credit risk, product and operations staff.",
  nnpc: "Nigeria's national oil and gas company. Recruits Graduate Trainees and Experienced Hires on its own careers page, fake NNPC adverts are very common.",
  nuprc: "Regulates upstream oil and gas exploration and production in Nigeria. Hires petroleum engineers, geoscientists, commercial analysts and regulatory officers.",
  nmdpra: "Regulates midstream and downstream petroleum and gas operations in Nigeria. Recruits engineering, safety, compliance and finance staff.",
  npa: "Runs Nigeria's seaports including Apapa, Tin Can Island, Onne, Port Harcourt and Calabar. Recruits marine officers, engineers and port admin staff.",
  nimasa: "Regulates maritime safety, shipping and cabotage in Nigerian waters. Hires maritime inspectors, marine engineers, legal officers and admin staff.",
  ncaa: "Regulates civil aviation safety and airworthiness in Nigeria. Recruits aviation safety inspectors, airworthiness engineers and regulatory specialists.",
  nrc: "Runs Nigeria's national rail passenger and freight network. Recruits railway engineers, locomotive technicians, station staff and admin officers.",

  // Identity, Elections, Telecoms, Tech, Health & Regulation
  nimc: "Runs Nigeria's National Identification Number (NIN) database and identity checks. Hires enrolment officers, software engineers, database admins and support staff.",
  inec: "Runs federal and state elections across Nigeria. Hires permanent electoral officers occasionally and large numbers of ad-hoc staff before polls.",
  npc: "Handles Nigeria's population census and birth and death registration. Recruits ad-hoc census enumerators and permanent statisticians.",
  ncc: "Regulates telecoms companies and spectrum licences in Nigeria. Recruits telecoms engineers, policy analysts, legal officers and consumer affairs staff.",
  nitda: "Drives Nigeria's IT policy, digital skills programmes and data standards. Hires software engineers, cybersecurity analysts and programme officers.",
  nafdac: "Regulates food, drugs, cosmetics, medical devices and packaged water in Nigeria. Recruits regulatory officers, pharmacists, food scientists and lab analysts.",
  nhia: "Runs Nigeria's national health insurance scheme and regulates HMOs. Hires health financing officers, actuaries, medical reviewers and admin staff.",

  // Judiciary
  scn: "Nigeria's highest court of appeal, sitting in Abuja. Recruits legal researchers, court registrars, judicial assistants and admin staff.",
  njc: "Handles judicial appointments and discipline across federal and state superior courts. Occasionally recruits legal, admin and ICT staff for its Abuja secretariat.",
  "bauchi-jsc": "Handles appointment, promotion and discipline of judicial staff in Bauchi State. Recruits magistrates, Sharia court judges, court registrars and support staff.",

  // Education Boards & Institutions

  nysc: "NYSC mobilises Nigerian graduates for one year of national service. This portal page covers mobilisation, registration, call-up letter, exemption, relocation and camp. It is not a staff job advert.",  jamb: "JAMB conducts UTME and admissions into Nigerian tertiary institutions. This portal page covers UTME registration, CAPS admission status and official JAMB links. It is not a staff job advert.",
  nuc: "Regulates and accredits universities across Nigeria. Recruits academic planners, accreditation officers and admin staff.",
  nbte: "Regulates polytechnics, monotechnics and technical colleges across Nigeria. Recruits technical education officers and admin staff.",
  trcn: "Registers and licences professional teachers across Nigeria. Recruits education officers, monitoring staff and admin personnel.",
  ubec: "Coordinates funding and standards for primary and junior secondary schools in Nigeria. Hires education planners, engineers and monitoring officers.",
  unizik: "Federal university in Awka, Anambra State. Staff jobs only, not student admission.",
  mouau: "Federal university of agriculture in Umudike, Abia State. Staff jobs only, not student admission.",
  fuhso: "Federal university of health sciences in Otukpo, Benue State. Staff jobs only, not student admission.",
  fuek: "Federal teacher-training university in Kontagora, Niger State. Recruits academic lecturers and non-teaching staff.",
  fpe: "Federal polytechnic in Ede, Osun State. Recruits lecturers, technologists, instructors and non-teaching staff.",
  asceta: "Abia State government college of education (technical) in Arochukwu. Recruits lecturers, instructors, librarians and non-teaching staff.",
  ogunteach: "Ogun State teaching internship in public schools. Internship, not permanent appointment.",
  "kaduna-subeb": "Manages public primary and basic education schools across Kaduna State. Recruits Assistant Education Officers (GL07), Education Officers II (GL08) and Education Officers I (GL09).",

  // Teaching & Specialist Hospitals
  uduth: "Federal teaching hospital in Sokoto State. Recruits resident doctors, medical officers, nurses, pharmacists, radiographers and allied health staff.",
  noh: "Federal hospital in Igbobi, Lagos, for bone and joint problems. Recruits doctors, nurses and clinical tutors.",
  adsphcda: "Runs primary health centres across Adamawa State. Recruits nurses, midwives, CHEWs and community health staff.",

  // Private Institutions & Employers (clearly marked as non-government)
  "fortune-university": "Private university at Magama, Toro LGA, Bauchi State. Not a federal appointment.",
  "claretian-university": "Private Catholic university in Nekede, Imo State. Not a government job.",
  "claretian-university-of-nigeria": "Private Catholic university in Nekede, Imo State. Not a government job.",
  "nigerian-breweries": "Private company (HEINEKEN), graduate trainee programme and experienced hires, not a government job. Application is free on the official careers page.",
  nb: "Private company (HEINEKEN), graduate trainee programme and experienced hires, not a government job. Application is free on the official careers page.",
  "zamfara-state-government": "Zamfara State Government civil service. State ministries, departments and agencies recruit through official Zamfara State notices; open jobs and closing dates are posted here when announced.",
};

const TEMPLATED_DESC_PATTERNS = [
  /^official nigerian government institution\.?$/i,
  /this page carries its official portal address/i,
  /^the .+ is a nigerian .+ institution\.?\s*$/i,
  /avoid fraudulent look-alike sites/i,
  /^official portal and recruitment status for /i,
  /^nigerian (?:federal|state|government) (?:agency|ministry|institution|parastatal)\.?$/i,
  /\bpremier military institution\b/i,
  /\bapex monetary authority\b/i,
  /\blead internal security agency\b/i,
];

function normalizeKey(value?: string | null): string {
  return String(value || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function isNameOnlyOrLocationStub(desc: string, name?: string | null, acronym?: string | null): boolean {
  const clean = desc.trim();
  if (clean.length < 24) return true;
  const cleanLower = clean.toLowerCase().replace(/[^a-z0-9\s]/g, "").trim();
  const nameLower = String(name || "").toLowerCase().replace(/[^a-z0-9\s]/g, "").trim();
  const acroLower = String(acronym || "").toLowerCase().replace(/[^a-z0-9\s]/g, "").trim();
  if (nameLower && cleanLower === nameLower) return true;
  if (acroLower && cleanLower === acroLower) return true;
  // Short name-plus-location stubs like "Federal University in Otukpo, Benue State."
  if (
    clean.length <= 75 &&
    nameLower &&
    cleanLower.startsWith(nameLower) &&
    !/\b(recruits?|hires?|staff|jobs?|hospital|police|customs|bank|oil|tax|schools?)\b/i.test(clean)
  ) {
    return true;
  }
  return false;
}

export function isTemplatedAgencyDescription(
  desc?: string | null,
  name?: string | null,
  acronym?: string | null,
): boolean {
  const clean = String(desc || "").trim();
  if (isNameOnlyOrLocationStub(clean, name, acronym)) return true;
  return TEMPLATED_DESC_PATTERNS.some((re) => re.test(clean));
}

export const AGENCY_PROFILE_ENTRIES: Readonly<Record<string, string>> = AGENCY_PROFILES;

export { normalizeKey as normalizeAgencyProfileKey };

export function getAgencyProfileDescription(input: {
  slug?: string | null;
  acronym?: string | null;
  name?: string | null;
  category?: string | null;
  description?: string | null;
  portalHost?: string | null;
}): string {
  const dbDesc = String(input.description || "").trim();
  if (dbDesc && !isTemplatedAgencyDescription(dbDesc, input.name, input.acronym)) {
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
    return `${name}${cat ? ` (${cat})` : ""}. Official adverts are posted on ${host}.`;
  }
  return `${name}${cat ? ` (${cat})` : ""}. Open jobs and closing dates are posted here when announced.`;
}
