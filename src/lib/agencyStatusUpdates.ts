// Checked recruitment-status updates for agency pages.
// Only add an entry when the facts come from the employer's own
// official source. Dates are the day RecruitmentAlert checked.

export interface AgencyStatusUpdate {
  checkedLabel: string;
  headline: string;
  summary: string;
  lastExercise: string;
  officialPortalLabel: string;
  officialPortalUrl: string;
  howToCheck: string;
  warning: string;
  nextStep: string;
  faqs: { question: string; answer: string }[];
}

const AGENCY_STATUS_UPDATES: Record<string, AgencyStatusUpdate> = {
  efcc: {
    checkedLabel: "Checked 15 Dec 2026",
    headline: "EFCC applications are closed. Review is ongoing.",
    summary:
      "The EFCC is not taking new applications right now. The last exercise closed on 1 Nov 2026, submitted applications are under review, and no shortlist or aptitude test date has been announced.",
    lastExercise: "Last exercise closed 1 Nov 2026.",
    officialPortalLabel: "recruitment.efcc.gov.ng",
    officialPortalUrl: "https://recruitment.efcc.gov.ng",
    howToCheck:
      "If you applied, sign in to recruitment.efcc.gov.ng and check your dashboard. Also watch the email address you registered with — shortlisted candidates are notified by email and through the portal.",
    warning:
      "The EFCC has disowned a fake notice claiming an aptitude test on 3 Dec 2026. Ignore test dates shared on WhatsApp or social media. EFCC recruitment is free — do not pay anybody.",
    nextStep:
      "Next step: shortlist notification by email and through the portal. The screening date is yet to be announced.",
    faqs: [
      {
        question: "Is EFCC recruiting now?",
        answer:
          "No. EFCC applications closed on 1 Nov 2026. Submitted applications are under review, and no shortlist or aptitude test date has been announced. Checked 15 Dec 2026.",
      },
      {
        question: "Has the EFCC shortlist come out?",
        answer:
          "No shortlist has been announced. Shortlisted candidates will be notified by email and through recruitment.efcc.gov.ng. The EFCC disowned a fake notice claiming a 3 Dec 2026 aptitude test.",
      },
      {
        question: "How do I check my EFCC application status?",
        answer:
          "Sign in to recruitment.efcc.gov.ng with the email and password you used to apply, then check your dashboard. Also watch your registered email.",
      },
    ],
  },
  ncs: {
    checkedLabel: "Checked 15 Dec 2026",
    headline: "Customs recruitment is at final-list and screening stage.",
    summary:
      "The Nigeria Customs Service released the final list for Assistant Superintendent of Customs II in its 2024/2025 exercise and directed successful candidates to upload medical fitness certificates. A later official notice also called shortlisted candidates in the 2026 exercise for physical screening and documentation. No new application window was shown in the official notices checked.",
    lastExercise: "Latest official stages checked: final ASC II list and physical screening/documentation notices in 2026.",
    officialPortalLabel: "customs.gov.ng",
    officialPortalUrl: "https://www.customs.gov.ng",
    howToCheck:
      "Check customs.gov.ng and the email or SMS you registered with. Successful ASC II candidates were directed to update.customs.gov.ng with their NIN or registered email for medical certificate upload.",
    warning:
      "Rely only on official Nigeria Customs Service channels and disregard messages from unauthorised persons. Do not pay anybody for a slot or shortlist.",
    nextStep:
      "Next step: follow the instructions sent to successful candidates through official Customs channels.",
    faqs: [
      { question: "Is Nigeria Customs recruiting now?", answer: "No new application window was shown in the official notices checked on 15 Dec 2026. The exercise was at final-list and screening/documentation stage." },
      { question: "Has the Customs final list come out?", answer: "Yes. Customs announced the final list for Assistant Superintendent of Customs II and directed successful candidates to check customs.gov.ng, national newspapers, registered email or SMS." },
      { question: "How do I check my Customs status?", answer: "Check customs.gov.ng and your registered email or SMS. Successful ASC II candidates were directed to update.customs.gov.ng for medical certificate upload." },
    ],
  },
  navy: {
    checkedLabel: "Checked 15 Dec 2026",
    headline: "Navy Batch 39 applications are closed. Test stage has passed.",
    summary:
      "Nigerian Navy Basic Training School Batch 39 applications ran from 2 Oct to 31 Oct 2026. Shortlisted candidates sat the aptitude test on 21 Nov 2026, and basic training for successful candidates is scheduled for the first quarter of 2027.",
    lastExercise: "Batch 39 closed 31 Oct 2026. Aptitude test was 21 Nov 2026.",
    officialPortalLabel: "joinnigeriannavy.navy.mil.ng",
    officialPortalUrl: "https://joinnigeriannavy.navy.mil.ng",
    howToCheck:
      "Sign in on joinnigeriannavy.navy.mil.ng and follow your status there. Use only the navy.mil.ng portal address.",
    warning:
      "Do not use old or look-alike Navy recruitment addresses, and do not pay anybody. Navy recruitment is free.",
    nextStep:
      "Next step: watch the official portal for screening and training instructions for successful Batch 39 candidates.",
    faqs: [
      { question: "Is Nigerian Navy recruiting now?", answer: "Batch 39 applications closed on 31 Oct 2026. Checked 15 Dec 2026." },
      { question: "Has the Navy Batch 39 test held?", answer: "Yes. The official portal timeline fixed the aptitude test for 21 Nov 2026 and basic training for the first quarter of 2027." },
      { question: "How do I check my Navy status?", answer: "Sign in on joinnigeriannavy.navy.mil.ng and follow your status there." },
    ],
  },
  army: {
    checkedLabel: "Checked 15 Dec 2026",
    headline: "Army Short Service Course 50/2027 reached selection board stage.",
    summary:
      "The Nigerian Army shortlisted candidates for Short Service Combatant Commission Course 50/2027 and directed them to report to the Nigerian Defence Academy Ribadu Campus, Kaduna, for the selection board from 23 Nov to 11 Dec 2026.",
    lastExercise: "SSCC Course 50/2027 selection board: 23 Nov to 11 Dec 2026.",
    officialPortalLabel: "nashortservice.army.mil.ng",
    officialPortalUrl: "https://nashortservice.army.mil.ng",
    howToCheck:
      "Check the shortlist and instructions on nashortservice.army.mil.ng, the Nigerian Army short service recruitment website.",
    warning:
      "Use only official Nigerian Army channels. Do not pay anybody for shortlisting, screening or a slot.",
    nextStep:
      "Next step: successful selection-board candidates should follow official Army instructions for the next stage.",
    faqs: [
      { question: "Is Nigerian Army recruiting now?", answer: "The checked official notice was for SSCC Course 50/2027 selection board from 23 Nov to 11 Dec 2026, not a new application window. Checked 15 Dec 2026." },
      { question: "Has the Army SSCC shortlist come out?", answer: "Yes. Shortlisted SSCC Course 50/2027 candidates were directed to report to NDA Ribadu Campus, Kaduna, from 23 Nov 2026." },
      { question: "How do I check my Army status?", answer: "Check nashortservice.army.mil.ng for the list and official instructions." },
    ],
  },
  naf: {
    checkedLabel: "Checked 15 Dec 2026",
    headline: "Air Force BMTC 47/2026 reached screening interview stage.",
    summary:
      "The Nigerian Air Force conducted the Zonal General Aptitude Test for BMTC 47/2026 on 24 Oct 2026 and shortlisted successful candidates for the Trades and Non-Tradesmen and Women Screening Interview. A repeat test was held on 21 Nov 2026 for eligible candidates who missed the first test, with screening interview commencing 23 Nov 2026.",
    lastExercise: "BMTC 47/2026 aptitude test: 24 Oct 2026. Screening interview commenced 23 Nov 2026.",
    officialPortalLabel: "nafrecruitment.airforce.mil.ng",
    officialPortalUrl: "https://nafrecruitment.airforce.mil.ng/updates/",
    howToCheck:
      "Check the updates page on nafrecruitment.airforce.mil.ng for shortlist downloads and screening instructions.",
    warning:
      "Use only the official NAF recruitment portal. Do not pay anybody for shortlisting or screening.",
    nextStep:
      "Next step: shortlisted candidates should follow the screening interview instructions on the official NAF portal.",
    faqs: [
      { question: "Is Nigerian Air Force recruiting now?", answer: "BMTC 47/2026 was at screening interview stage in the official updates checked on 15 Dec 2026, not a new application window." },
      { question: "Has the NAF BMTC 47 shortlist come out?", answer: "Yes. Candidates successful in the 24 Oct 2026 aptitude test were shortlisted for screening interview, with the list on the official portal." },
      { question: "How do I check my NAF status?", answer: "Check nafrecruitment.airforce.mil.ng/updates for the shortlist and instructions." },
    ],
  },
  psc: {
    checkedLabel: "Checked 15 Dec 2026",
    headline: "Police constable applications closed 8 Feb 2026.",
    summary:
      "The Police Service Commission and Nigeria Police Force recruited 50,000 constables. Applications opened 15 Dec 2025 and the deadline was extended to close on 8 Feb 2026. Applicants should check their portal dashboard for shortlisting and screening updates.",
    lastExercise: "50,000 constables exercise closed 8 Feb 2026 after extension.",
    officialPortalLabel: "npfapplication.psc.gov.ng",
    officialPortalUrl: "https://npfapplication.psc.gov.ng",
    howToCheck:
      "Log in to npfapplication.psc.gov.ng and check your dashboard. Shortlisted candidates are notified by email, SMS and portal dashboard.",
    warning:
      "Application is free. The PSC warned against fake recruitment portals and fraudsters. Do not pay anybody.",
    nextStep:
      "Next step: await shortlisting, physical and credential screening, and further official instructions on the portal.",
    faqs: [
      { question: "Is Police Service Commission recruiting now?", answer: "The 50,000 constables application closed on 8 Feb 2026 after extension. Checked 15 Dec 2026." },
      { question: "How do I check my police application status?", answer: "Log in to npfapplication.psc.gov.ng and check your dashboard. Shortlisted candidates are notified by email, SMS and dashboard." },
      { question: "Is police recruitment free?", answer: "Yes. PSC said no payment is required at any stage." },
    ],
  },
  npf: {
    checkedLabel: "Checked 15 Dec 2026",
    headline: "Police constable applications closed 8 Feb 2026.",
    summary:
      "The Nigeria Police Force and Police Service Commission recruited 50,000 constables. Applications opened 15 Dec 2025 and the deadline was extended to close on 8 Feb 2026. Applicants should check their portal dashboard for shortlisting and screening updates.",
    lastExercise: "50,000 constables exercise closed 8 Feb 2026 after extension.",
    officialPortalLabel: "npfapplication.psc.gov.ng",
    officialPortalUrl: "https://npfapplication.psc.gov.ng",
    howToCheck:
      "Log in to npfapplication.psc.gov.ng and check your dashboard. Shortlisted candidates are notified by email, SMS and portal dashboard.",
    warning:
      "Application is free. Beware fake recruitment portals and fraudsters. Do not pay anybody.",
    nextStep:
      "Next step: await shortlisting, physical and credential screening, and further official instructions on the portal.",
    faqs: [
      { question: "Is Nigeria Police recruiting now?", answer: "The 50,000 constables application closed on 8 Feb 2026 after extension. Checked 15 Dec 2026." },
      { question: "How do I check my police application status?", answer: "Log in to npfapplication.psc.gov.ng and check your dashboard. Shortlisted candidates are notified by email, SMS and dashboard." },
      { question: "Is police recruitment free?", answer: "Yes. PSC said no payment is required at any stage." },
    ],
  },
  nimc: {
    checkedLabel: "Checked 15 Dec 2026",
    headline: "NIMC says it is not recruiting.",
    summary:
      "The National Identity Management Commission fraud alert says the Commission is currently not engaged in any recruitment exercise and directs the public to its careers page and official website for valid information.",
    lastExercise: "No current recruitment exercise announced on the official NIMC fraud alert checked.",
    officialPortalLabel: "nimc.gov.ng",
    officialPortalUrl: "https://nimc.gov.ng/fraud-alert/",
    howToCheck:
      "Check nimc.gov.ng and the NIMC careers page only. Do not trust recruitment news shared elsewhere.",
    warning:
      "NIMC warned about fake recruitment news. Do not pay anybody or submit details on unofficial sites.",
    nextStep:
      "Next step: wait for an official NIMC announcement on nimc.gov.ng before applying for anything.",
    faqs: [
      { question: "Is NIMC recruiting now?", answer: "No. NIMC says it is currently not engaged in any recruitment exercise. Checked 15 Dec 2026." },
      { question: "How do I check NIMC recruitment safely?", answer: "Use nimc.gov.ng and the NIMC careers page only." },
      { question: "Should I pay for NIMC recruitment?", answer: "No. Beware fake recruitment news and do not pay anybody." },
    ],
  },

};

export function getAgencyStatusUpdate(slug: string | null | undefined): AgencyStatusUpdate | null {
  if (!slug) return null;
  return AGENCY_STATUS_UPDATES[slug.toLowerCase()] ?? null;
}
