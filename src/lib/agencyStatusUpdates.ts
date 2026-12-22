// Checked recruitment-status updates for agency pages.
// Only add an entry when the facts come from the employer's own
// official source. Dates are the day RecruitmentAlert checked.

export interface AgencyStatusUpdate {
  checkedDate: string; // ISO yyyy-mm-dd, drives sitemap lastmod
  checkedLabel: string;
  headline: string;
  summary: string;
  lastExercise: string;
  officialPortalLabel: string;
  officialPortalUrl: string;
  howToCheck: string;
  warning: string;
  nextStep: string;
  // True only when applications are open right now on the official
  // portal (checked). The agency template must not then tell readers
  // to wait for an alert or that no application is open.
  applicationsOpen?: boolean;
  // Set when the official process charges a fee, so the template's
  // generic "government recruitment is free" line is replaced with
  // the checked truth instead of contradicting the status box.
  feeAnswer?: string;
  statusHeading?: string;
  // Candidate hubs (JAMB) are searched by exam intent, not staff
  // recruitment intent: the template uses these instead of the
  // generic recruitment title, headings and duplicate FAQs.
  candidateHub?: boolean;
  candidateAlertHeading?: string;
  candidateAlertText?: string;
  portalSafetyText?: string;
  closingSafetyText?: string;
  seoTitle?: string;
  seoDescription?: string;
  guideLinks?: { slug: string; label: string }[];
  keyDates?: { label: string; value: string; note?: string }[];
  fees?: { label: string; value: string }[];
  officialLinks?: { label: string; url: string; note: string }[];
  steps?: string[];
  coverImage?: string;
  coverAlt?: string;
  faqs: { question: string; answer: string }[];
}

const AGENCY_STATUS_UPDATES: Record<string, AgencyStatusUpdate> = {
  nysc: {
    checkedDate: "2026-12-20",
    checkedLabel: "Checked 20 Dec 2026",
    headline: "NYSC registration is closed right now. No batch is open.",
    summary: "For prospective and serving corps members. This is not an NYSC staff job advert.",
    lastExercise: "Official portal checked 20 Dec 2026: no batch is open at the moment. Next batch will show on the portal when registration opens.",
    officialPortalLabel: "portal.nysc.org.ng",
    officialPortalUrl: "https://portal.nysc.org.ng/nysc/",
    howToCheck: "Use nysc.gov.ng for official news and timetable, and portal.nysc.org.ng for registration, dashboard, call-up letter, exclusion letter and relocation. Locally trained graduates must first be on the senate list submitted by their institution.",
    warning: "RecruitmentAlert is not NYSC. Do not pay anybody for mobilisation, preferred posting, relocation or call-up letter. Never register by proxy and never send your portal password to an agent.",
    nextStep: "Next step: verify your senate list details with your institution now, prepare email, phone and passport photo, then register only when the official portal shows an open batch.",
    candidateHub: true,
    candidateAlertHeading: "NYSC registration is closed right now",
    candidateAlertText: "Join Telegram for NYSC mobilisation, senate list, call-up letter and camp updates, and save NYSC below.",
    portalSafetyText: "Use nysc.gov.ng for official news and timetable, and portal.nysc.org.ng for registration and dashboard. Ignore any other NYSC link shared on WhatsApp.",
    closingSafetyText: "No batch is open right now, checked 20 Dec 2026. Verify your senate list details and wait for the official portal to show the next batch.",
    seoTitle: "NYSC Portal: Registration, Mobilisation, Call-Up Letter & Exemption | RecruitmentAlert",
    seoDescription: "NYSC portal guide for corps members: registration status, senate list, call-up letter, exemption and exclusion, relocation, orientation camp, PPA and certificate. Checked 20 Dec 2026.",
    statusHeading: "NYSC portal status: mobilisation and registration",
    feeAnswer: "Online call-up letter printing is optional, not a condition for service. You can collect from your school instead. Confirm any amount on the official portal before paying.",
    coverImage: "/blog/nysc-portal-registration-mobilisation-guide.svg",
    coverAlt: "Nigerian graduates preparing NYSC registration documents",
    keyDates: [
      { label: "Registration now", value: "Closed", note: "No batch open, checked 20 Dec 2026" },
      { label: "Next batch", value: "Not announced", note: "Watch official portal only" },
      { label: "Orientation camp", value: "3 weeks", note: "Compulsory first part of service" },
      { label: "Service year", value: "12 months", note: "Camp, PPA, CDS, passing out" },
      { label: "Exemption age", value: "Over 30", note: "Age at graduation" },
      { label: "Relocation stop", value: "6 months", note: "Into service year, NYSC guidance" },
    ],
    fees: [
      { label: "Senate list check", value: "Free" },
      { label: "Call-up letter from school", value: "Free route" },
      { label: "Online call-up printing", value: "Optional" },
      { label: "Preferred posting", value: "Not for sale" },
      { label: "Relocation agent", value: "Do not pay" },
    ],
    officialLinks: [
      { label: "nysc.gov.ng", url: "https://nysc.gov.ng", note: "Official NYSC website and news" },
      { label: "portal.nysc.org.ng", url: "https://portal.nysc.org.ng/nysc/", note: "Registration and dashboard" },
      { label: "NYSC FAQ", url: "https://www.nysc.gov.ng/faq.html", note: "Registration, relocation and corrections" },
    ],
    steps: [
      "Confirm your name and details on your institution senate list.",
      "Prepare functional email, Nigerian phone number and white-background passport photo.",
      "When a batch opens, register yourself on portal.nysc.org.ng. Never by proxy.",
      "Keep your call-up number safe and print or collect your call-up letter.",
      "Report to camp with original credentials. Foreign-trained graduates complete physical verification in camp.",
    ],
    guideLinks: [
      { slug: "nysc-portal-registration-mobilisation-guide", label: "NYSC portal and registration step by step" },
      { slug: "nysc-senate-list-call-up-letter-how-to-check", label: "Senate list and call-up letter: how to check" },
      { slug: "nysc-name-not-found-on-senate-list-what-to-do", label: "Name not found on senate list: what to do" },
      { slug: "nysc-exemption-exclusion-certificate-who-qualifies", label: "Exemption and exclusion: who qualifies" },
      { slug: "nysc-relocation-redeployment-marital-health-grounds", label: "Relocation on marital and health grounds" },
      { slug: "nysc-orientation-camp-ppa-certificate-guide", label: "Camp, PPA, CDS and certificate guide" },
    ],
    faqs: [
      { question: "Is NYSC registration open now?", answer: "No. The official portal says no batch is open at the moment, checked 20 Dec 2026. The next batch will show on portal.nysc.org.ng when registration opens." },
      { question: "What is the official NYSC portal?", answer: "portal.nysc.org.ng is the registration portal. nysc.gov.ng is the official website for news and timetable." },
      { question: "Why can I not register?", answer: "For locally trained graduates, only names on the senate or academic board approved list submitted by the institution can register. Correct errors through your institution Student Affairs office." },
      { question: "How do I get my call-up letter?", answer: "Print online if you subscribed for online processing, or collect your call-up number and letter from your school. Online printing is optional." },
      { question: "Who gets NYSC exemption?", answer: "Graduates over 30 at graduation and other categories in the NYSC Act, including those who served in the Armed Forces or Police for more than nine months. Home-trained graduates collect from their institution." },
      { question: "I am a part-time graduate. What do I do?", answer: "Register online when the portal opens and print your Exclusion Letter from your dashboard." },
      { question: "Can I pay for relocation or preferred state?", answer: "No. Relocation is through official marital or health grounds with evidence. Do not pay an agent." },
      { question: "How long is NYSC camp and service?", answer: "Orientation camp is 3 weeks. The full service year is 12 months: camp, primary assignment, CDS and passing out." },
      { question: "Is this an NYSC staff job?", answer: "No. This page is for prospective and serving corps members. No NYSC staff job is listed on RecruitmentAlert right now." },
    ],
  },

  jamb: {
    checkedDate: "2026-12-21",
    checkedLabel: "Checked 21 Dec 2026",
    headline: "JAMB 2027 UTME registration is open. No JAMB staff job is listed here.",
    summary: "For UTME and admission candidates. This is not a JAMB staff job advert.",
    lastExercise: "UTME 2027: e-PIN to 15 Jan 2027, registration to 17 Jan 2027, mock selection closed 20 Dec 2026. Direct Entry documents: 18 Jan to 10 Mar 2027.",
    officialPortalLabel: "jamb.gov.ng",
    officialPortalUrl: "https://jamb.gov.ng",
    howToCheck: "Use only jamb.gov.ng addresses: prereg.jamb.gov.ng to start pre-registration and efacility.jamb.gov.ng for CAPS admission status and change of course or institution. Generate your profile code free on jamb.gov.ng or the JAMB pre-registration app; the SMS route to 55019 or 66019 costs ₦100.",
    warning: "RecruitmentAlert is not JAMB. Do not pay anybody for admission, score upgrade, CAPS upgrade or a special registration link, and never send your JAMB password to an agent.",
    nextStep: "Next step: mock selection closed 20 Dec 2026. Buy the correct e-PIN before 15 Jan and complete CBT registration by 17 Jan 2027.",
    applicationsOpen: true,
    candidateHub: true,
    candidateAlertHeading: "JAMB UTME registration is open",
    candidateAlertText: "Join Telegram for candidate updates on registration, CAPS, admission and result, and save JAMB below.",
    portalSafetyText: "Use prereg.jamb.gov.ng to start pre-registration and efacility.jamb.gov.ng for CAPS. Ignore any other JAMB link shared on WhatsApp.",
    closingSafetyText: "Mock selection closed 20 Dec 2026, e-PIN sales close 15 Jan 2027 and registration closes 17 Jan 2027. Finish at an accredited CBT centre.",
    seoTitle: "JAMB Portal 2027: UTME Registration, CAPS, Profile Code & Result | RecruitmentAlert",
    seoDescription: "JAMB portal guide for candidates: 2027 UTME registration dates and fees, profile code, e-PIN, CAPS admission status, change of course, Direct Entry, mock and result checking. Checked 21 Dec 2026.",
    statusHeading: "JAMB portal status: UTME and CAPS",
    feeAnswer: "UTME fees are ₦7,200 without mock and ₦8,700 with mock. Pay only through official JAMB channels. Checking CAPS admission status is free.",
    coverImage: "/blog/jamb-2027-utme-registration-dates-fees-how-to-register.svg",
    coverAlt: "Nigerian candidate preparing for JAMB UTME registration",
    keyDates: [
      { label: "Mock selection closed", value: "20 Dec 2026", note: "Closed" },
      { label: "e-PIN sales close", value: "15 Jan 2027" },
      { label: "Registration closes", value: "17 Jan 2027", note: "Finish at accredited CBT centre" },
      { label: "Mock exam", value: "20 Feb 2027" },
      { label: "UTME", value: "15 to 25 Mar 2027" },
      { label: "Direct Entry documents", value: "18 Jan to 10 Mar 2027" },
      { label: "2026 poly / COE admission", value: "To 31 Dec 2026", note: "Check CAPS" },
    ],
    fees: [
      { label: "UTME without mock", value: "₦7,200" },
      { label: "UTME with mock", value: "₦8,700" },
      { label: "Profile code", value: "Free online" },
      { label: "Profile code by SMS", value: "₦100" },
      { label: "CAPS checking", value: "Free" },
    ],
    officialLinks: [
      { label: "jamb.gov.ng", url: "https://jamb.gov.ng", note: "Official JAMB website and news" },
      { label: "prereg.jamb.gov.ng", url: "https://prereg.jamb.gov.ng", note: "Start pre-registration" },
      { label: "efacility.jamb.gov.ng", url: "https://efacility.jamb.gov.ng", note: "CAPS, admission and change of course" },
    ],
    steps: [
      "Generate your profile code free on jamb.gov.ng or the JAMB pre-registration app.",
      "Buy the correct e-PIN before 15 Jan 2027.",
      "Choose English plus three subjects for your exact course.",
      "Finish biometric registration at an accredited CBT centre by 17 Jan 2027.",
      "If you wrote in 2026, check and accept admission only on CAPS.",
    ],
    guideLinks: [
      { slug: "jamb-2027-utme-registration-dates-fees-how-to-register", label: "JAMB 2027 UTME dates, fees and how to register" },
      { slug: "jamb-caps-admission-status-2026-how-to-check-accept", label: "JAMB CAPS admission status 2026: check and accept" },
      { slug: "jamb-change-of-course-institution-2026-how-to-do-it", label: "JAMB change of course and institution 2026" },
      { slug: "jamb-profile-code-epin-cbt-centres-2027", label: "Profile code, e-PIN and CBT centres" },
      { slug: "jamb-subject-combination-guide-2027", label: "Subject combination: choose before you register" },
      { slug: "jamb-result-direct-entry-mock-2027", label: "Result, Direct Entry and mock dates" },
    ],
    faqs: [
      { question: "Is JAMB UTME registration open?", answer: "Yes. 2027 UTME registration runs 7 Dec 2026 to 17 Jan 2027, e-PIN sales close 15 Jan 2027, and mock selection closed 20 Dec 2026. Checked 21 Dec 2026." },
      { question: "What is the official JAMB portal?", answer: "jamb.gov.ng is the official site. Use prereg.jamb.gov.ng for pre-registration and efacility.jamb.gov.ng for CAPS and change of course or institution." },
      { question: "How do I check JAMB CAPS admission status?", answer: "Log in at efacility.jamb.gov.ng, select Check Admission Status, choose 2026, then Access My CAPS and Admission Status. Checking is free." },
      { question: "Is this a JAMB staff job?", answer: "No. This page is for UTME and admission candidates. No JAMB staff job is listed on RecruitmentAlert right now." },
      { question: "How do I get JAMB profile code?", answer: "Generate it free on jamb.gov.ng or the JAMB pre-registration app. SMS to 55019 or 66019 costs ₦100." },
      { question: "How much is JAMB e-PIN 2027?", answer: "UTME is ₦7,200 without mock and ₦8,700 with mock. e-PIN sales close 15 Jan 2027." },
      { question: "Where do I complete JAMB registration?", answer: "At an accredited CBT centre for biometric capture and final registration by 17 Jan 2027. You can start at prereg.jamb.gov.ng." },
      { question: "What subjects should I choose?", answer: "English plus three subjects required for your course and institution. Check exact requirements before CBT registration; wrong subjects can block admission." },
      { question: "When is JAMB mock and UTME 2027?", answer: "Mock selection closed 20 Dec 2026, mock exam is 20 Feb 2027, and UTME is 15 to 25 Mar 2027." },
      { question: "When is Direct Entry document submission?", answer: "18 Jan to 10 Mar 2027 through the official JAMB process." },
      { question: "How will I check JAMB result and admission?", answer: "When JAMB announces result release, use official jamb.gov.ng routes. For admission, check CAPS on efacility.jamb.gov.ng and accept only there." },
    ],
  },
  efcc: {
    checkedDate: "2026-12-15",
    checkedLabel: "Checked 15 Dec 2026",
    headline: "EFCC applications are closed. Review is ongoing.",
    summary:
      "The EFCC is not taking new applications right now. The last exercise closed on 1 Nov 2026, submitted applications are under review, and no shortlist or aptitude test date has been announced.",
    lastExercise: "Last exercise closed 1 Nov 2026.",
    officialPortalLabel: "recruitment.efcc.gov.ng",
    officialPortalUrl: "https://recruitment.efcc.gov.ng",
    howToCheck:
      "If you applied, sign in to recruitment.efcc.gov.ng and check your dashboard. Also watch the email address you registered with, shortlisted candidates are notified by email and through the portal.",
    warning:
      "The EFCC has disowned a fake notice claiming an aptitude test on 3 Dec 2026. Ignore test dates shared on WhatsApp or social media. EFCC recruitment is free, do not pay anybody.",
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
      { question: "How do I apply for EFCC recruitment 2026?", answer: "You cannot apply now. Applications closed on 1 Nov 2026. When a new exercise opens, apply only on recruitment.efcc.gov.ng." },
      { question: "What is the EFCC recruitment closing date?", answer: "The last exercise closed on 1 Nov 2026. No new closing date has been announced." },
    ],
  },
  ncs: {
    checkedDate: "2026-12-15",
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
    checkedDate: "2026-12-15",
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
    checkedDate: "2026-12-15",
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
      { question: "How do I apply for Nigeria Army recruitment 2026?", answer: "No new Army application window was shown in the official notice checked. SSCC Course 50/2027 was at selection board stage from 23 Nov to 11 Dec 2026. Apply only through official Nigerian Army channels when a new advert opens." },
      { question: "When is Nigeria Army recruitment 2026?", answer: "No new recruitment opening date has been announced in the official notice checked. Watch official Nigerian Army channels." },
      { question: "How do I check Nigeria Army shortlisted candidates 2026?", answer: "Check nashortservice.army.mil.ng for SSCC Course 50/2027 shortlist and instructions." },
    ],
  },
  naf: {
    checkedDate: "2026-12-15",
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
    checkedDate: "2026-12-15",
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
    checkedDate: "2026-12-15",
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
      { question: "How do I apply for Nigeria Police recruitment 2026?", answer: "You cannot apply now. The 50,000 constables application closed on 8 Feb 2026. When a new exercise opens, apply only on npfapplication.psc.gov.ng." },
      { question: "What is the Nigeria Police recruitment closing date?", answer: "The last constables exercise closed on 8 Feb 2026 after extension. No new closing date has been announced." },
    ],
  },
  nimc: {
    checkedDate: "2026-12-15",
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
  nda: {
    checkedDate: "2026-12-15",
    checkedLabel: "Checked 15 Dec 2026",
    headline: "NDA 79 Regular Course applications are open. Apply by 29 Apr 2027.",
    summary:
      "The Nigerian Defence Academy 79 Regular Course application opened on 23 Nov 2026. Media reports of the advert give a closing date of 30 Apr 2027, but the official application portal listing shows 29 Apr 2027, apply by 29 Apr 2027 to be safe. Application fee is ₦7,100. Screening is reported for 8 June 2027.",
    lastExercise: "79 Regular Course: opened 23 Nov 2026. Portal shows closing 29 Apr 2027; advert reports say 30 Apr 2027.",
    officialPortalLabel: "rc.nda.edu.ng",
    officialPortalUrl: "https://rc.nda.edu.ng",
    howToCheck:
      "Apply only on rc.nda.edu.ng: download the advert, create an account, pay the application fee through Remita (RRR), verify your NIN, fill the form, submit, then download your acknowledgement and LGA forms. Eligibility reported from the advert: age 17–21 by Aug 2027, single, five O'Level credits including English and Mathematics in not more than two sittings, UTME score 210 for Engineering and 180 for other courses. Confirm every requirement in the official advert before you pay.",
    warning:
      "The application fee is paid only through the official portal Remita process, once, for this application. Do not pay any person, agent or WhatsApp number for admission, screening or a slot.",
    nextStep:
      "Next step: apply now on rc.nda.edu.ng and complete your application by 29 Apr 2027, then keep your acknowledgement form. Screening is reported for 8 June 2027, confirm on the portal. Not ready yet? Sign up for a free NDA alert on RecruitmentAlert so you do not miss the closing date.",
    applicationsOpen: true,
    feeAnswer:
      "NDA Regular Course admission charges a ₦7,100 application fee, paid once, paid only through Remita (RRR) on the official portal rc.nda.edu.ng. Do not pay any person, agent or WhatsApp number for admission, screening or a slot.",
    faqs: [
      { question: "Is NDA recruiting now?", answer: "Yes. The 79 Regular Course application opened 23 Nov 2026 on rc.nda.edu.ng. The portal shows closing 29 Apr 2027 while advert reports say 30 Apr 2027, so apply by 29 Apr 2027. Checked 15 Dec 2026." },
      { question: "How much is the NDA application fee?", answer: "₦7,100, paid through Remita (RRR) on the official portal rc.nda.edu.ng only." },
      { question: "How do I apply for NDA 79 Regular Course?", answer: "On rc.nda.edu.ng: download the advert, create an account, pay via Remita, verify NIN, fill and submit the form, then download acknowledgement and LGA forms." },
    ],
  },
  fcsc: {
    checkedDate: "2026-12-15",
    checkedLabel: "Checked 15 Dec 2026",
    headline: "FCSC is not recruiting now. CBT date still not announced.",
    summary:
      "The Federal Civil Service Commission is not taking new applications. Its last exercise, 70 positions across 19 MDAs advertised in January 2025, closed on 17 Mar 2025 after extension. The shortlist came out in July 2025, but the computer-based test had still not held and no CBT date had been announced in updates checked up to late 2026. The old vacancy listing still showing on the portal is that closed 2025 exercise, not a new opening.",
    lastExercise: "Last exercise: 70 positions in 19 MDAs, closed 17 Mar 2025. Shortlist out July 2025; CBT pending, no date.",
    officialPortalLabel: "recruitment.fedcivilservice.gov.ng",
    officialPortalUrl: "https://recruitment.fedcivilservice.gov.ng",
    howToCheck:
      "If you applied in 2025, sign in on recruitment.fedcivilservice.gov.ng and watch your registered email for the CBT announcement. Do not start a new application from the old listing.",
    warning:
      "FCSC recruitment is free. Beware fake FCSC portals and anyone asking for money for shortlisting or CBT slots.",
    nextStep:
      "Next step: shortlisted candidates should await the official CBT date on the FCSC portal. Everyone else should wait for a new official advert.",
    faqs: [
      { question: "Is FCSC recruiting now?", answer: "No. The last FCSC exercise closed on 17 Mar 2025. The shortlist came out in July 2025 and the CBT date is still not announced. Checked 15 Dec 2026." },
      { question: "Has the FCSC shortlist come out?", answer: "Yes, in July 2025. The computer-based test for shortlisted candidates had not held and no date was announced in updates checked." },
      { question: "How do I check my FCSC status?", answer: "Sign in on recruitment.fedcivilservice.gov.ng and watch your registered email for the CBT announcement." },
      { question: "Is Federal Civil Service Commission recruitment out?", answer: "No new FCSC recruitment is out. The last exercise closed on 17 Mar 2025 and the CBT date is still not announced. Checked 15 Dec 2026." },
      { question: "How do I apply for FCSC recruitment?", answer: "You cannot apply now. Wait for a new official advert, then apply only on recruitment.fedcivilservice.gov.ng." },
    ],
  },

  cdcfib: {
    checkedDate: "2026-12-19",
    checkedLabel: "Checked 19 Dec 2026",
    headline: "CDCFIB final stage closed 28 Nov 2026. Final list awaited.",
    summary: "CDCFIB final list awaited. Recruitment is closed to new applicants and the final-stage window closed 28 Nov 2026. Existing NSCDC, NIS, NCoS and FFS candidates should check their status on the official portal.",
    lastExercise: "2024/2025 exercise: applications in 2025; final-stage window closed 28 Nov 2026.",
    officialPortalLabel: "recruitment.cdcfib.gov.ng",
    officialPortalUrl: "https://recruitment.cdcfib.gov.ng",
    howToCheck: "Existing candidates should log in on recruitment.cdcfib.gov.ng with their NIN and phone number or Screening ID and check application status. There is no separate portal for each service.",
    warning: "The NDLEA drug test for this exercise was free. Do not pay anybody for drug-test booking, shortlisting, appointment letters or a slot. Ignore final-list PDFs from unknown sites.",
    nextStep: "Next step: watch recruitment.cdcfib.gov.ng for the final list and appointment instructions.",
    faqs: [
      { question: "Is CDCFIB recruiting now?", answer: "No new applications are open. The final-stage window closed on 28 Nov 2026 and the final list is awaited. Timeline: final-stage portal opened 28 Oct 2026, first deadline 14 Nov, extended to 28 Nov 2026. The official portal says final outcome will be communicated through the portal after screening; no final-list date was shown when checked 19 Dec 2026. Checked 19 Dec 2026." },
      { question: "Has the CDCFIB final list come out?", answer: "No final list or date was shown on the official portal checked. Candidates check their own status on recruitment.cdcfib.gov.ng." },
      { question: "How do I check my CDCFIB status?", answer: "Log in on recruitment.cdcfib.gov.ng with your NIN and phone number or Screening ID." },
    ],
  },
  nis: {
    checkedDate: "2026-12-19",
    checkedLabel: "Checked 19 Dec 2026",
    headline: "Immigration recruitment final stage closed. Final list awaited.",
    summary: "Nigeria Immigration Service recruitment runs through CDCFIB, not a separate NIS portal. The joint NSCDC, NIS, NCoS and FFS exercise is closed to new applicants; the final-stage documents and free NDLEA drug-test window closed on 28 Nov 2026, and no final list date was shown on the official portal checked.",
    lastExercise: "CDCFIB 2024/2025 exercise final-stage window closed 28 Nov 2026.",
    officialPortalLabel: "recruitment.cdcfib.gov.ng",
    officialPortalUrl: "https://recruitment.cdcfib.gov.ng",
    howToCheck: "Existing NIS candidates should log in on recruitment.cdcfib.gov.ng with NIN and phone number or Screening ID and check status there.",
    warning: "There is no separate Immigration recruitment portal for this exercise. Do not pay anybody for shortlisting, drug test or appointment.",
    nextStep: "Next step: watch recruitment.cdcfib.gov.ng for final list and appointment instructions.",
    faqs: [
      { question: "Is Immigration Service recruiting now?", answer: "No new NIS applications are open. Recruitment is through CDCFIB and the final-stage window closed 28 Nov 2026. Checked 19 Dec 2026." },
      { question: "Where do I check NIS status?", answer: "On recruitment.cdcfib.gov.ng, using your NIN and phone number or Screening ID." },
      { question: "Has the NIS final list come out?", answer: "No final list or date was shown on the official CDCFIB portal checked." },
    ],
  },
  nscdc: {
    checkedDate: "2026-12-19",
    checkedLabel: "Checked 19 Dec 2026",
    headline: "Civil Defence recruitment final stage closed. Final list awaited.",
    summary: "NSCDC recruitment runs through CDCFIB with NIS, NCoS and FFS. The exercise is closed to new applicants; shortlisted final-stage candidates had until 28 Nov 2026 to confirm documents and book the free NDLEA Drug Integrity Test. No final list date was shown on the official portal checked.",
    lastExercise: "CDCFIB 2024/2025 exercise final-stage window closed 28 Nov 2026.",
    officialPortalLabel: "recruitment.cdcfib.gov.ng",
    officialPortalUrl: "https://recruitment.cdcfib.gov.ng",
    howToCheck: "Existing NSCDC candidates should log in on recruitment.cdcfib.gov.ng with NIN and phone number or Screening ID.",
    warning: "Do not pay anybody for Civil Defence shortlisting, drug test, appointment letter or slot. Ignore final-list PDFs from unknown sites.",
    nextStep: "Next step: watch recruitment.cdcfib.gov.ng for the final list and appointment instructions.",
    faqs: [
      { question: "Is NSCDC recruiting now?", answer: "No new applications are open. The CDCFIB final-stage window closed 28 Nov 2026. Checked 19 Dec 2026." },
      { question: "How do I check NSCDC status?", answer: "Log in on recruitment.cdcfib.gov.ng with your NIN and phone number or Screening ID." },
      { question: "Has the NSCDC final list come out?", answer: "No final list or date was shown on the official portal checked." },
    ],
  },
  ffs: {
    checkedDate: "2026-12-19",
    checkedLabel: "Checked 19 Dec 2026",
    headline: "Fire Service recruitment final stage closed. Final list awaited.",
    summary: "Federal Fire Service recruitment runs through CDCFIB with NSCDC, NIS and NCoS. New applications are closed; the final-stage documents and free NDLEA drug-test window closed on 28 Nov 2026, and no final list date was shown on the official portal checked.",
    lastExercise: "CDCFIB 2024/2025 exercise final-stage window closed 28 Nov 2026.",
    officialPortalLabel: "recruitment.cdcfib.gov.ng",
    officialPortalUrl: "https://recruitment.cdcfib.gov.ng",
    howToCheck: "Existing FFS candidates should log in on recruitment.cdcfib.gov.ng with NIN and phone number or Screening ID.",
    warning: "Do not pay anybody for Fire Service shortlisting, drug test, appointment or slot.",
    nextStep: "Next step: watch recruitment.cdcfib.gov.ng for final list and appointment instructions.",
    faqs: [
      { question: "Is Federal Fire Service recruiting now?", answer: "No new applications are open. The CDCFIB final-stage window closed 28 Nov 2026. Checked 19 Dec 2026." },
      { question: "How do I check FFS status?", answer: "Log in on recruitment.cdcfib.gov.ng with your NIN and phone number or Screening ID." },
      { question: "Has the FFS final list come out?", answer: "No final list or date was shown on the official portal checked." },
    ],
  },
  ncos: {
    checkedDate: "2026-12-19",
    checkedLabel: "Checked 19 Dec 2026",
    headline: "Correctional Service recruitment final stage closed. Final list awaited.",
    summary: "Nigerian Correctional Service recruitment runs through CDCFIB with NSCDC, NIS and FFS. New applications are closed; final-stage candidates had until 28 Nov 2026 for documents and the free NDLEA Drug Integrity Test. No final list date was shown on the official portal checked.",
    lastExercise: "CDCFIB 2024/2025 exercise final-stage window closed 28 Nov 2026.",
    officialPortalLabel: "recruitment.cdcfib.gov.ng",
    officialPortalUrl: "https://recruitment.cdcfib.gov.ng",
    howToCheck: "Existing NCoS candidates should log in on recruitment.cdcfib.gov.ng with NIN and phone number or Screening ID.",
    warning: "Do not pay anybody for Correctional Service shortlisting, drug test, appointment letter or slot.",
    nextStep: "Next step: watch recruitment.cdcfib.gov.ng for final list and appointment instructions.",
    faqs: [
      { question: "Is Correctional Service recruiting now?", answer: "No new applications are open. The CDCFIB final-stage window closed 28 Nov 2026. Checked 19 Dec 2026." },
      { question: "How do I check NCoS status?", answer: "Log in on recruitment.cdcfib.gov.ng with your NIN and phone number or Screening ID." },
      { question: "Has the NCoS final list come out?", answer: "No final list or date was shown on the official portal checked." },
    ],
  },
  frsc: {
    checkedDate: "2026-12-15",
    checkedLabel: "Checked 15 Dec 2026",
    headline: "FRSC applications closed. Candidates invited in batches.",
    summary: "FRSC 2026 applications opened on 3 July 2026 for four weeks and are now closed. The official portal says existing applicants will be contacted for further steps. Reports of the Corps' September 2026 clarification say candidates who passed screening and interviews were invited in batches to training schools and the FRSC Academy, with no appointment letter issued at that stage.",
    lastExercise: "2026 exercise opened 3 July 2026 for four weeks; portal now closed.",
    officialPortalLabel: "recruitment.frsc.gov.ng",
    officialPortalUrl: "https://recruitment.frsc.gov.ng",
    howToCheck: "Log in on recruitment.frsc.gov.ng and check your dashboard, registered email and phone for invitation messages.",
    warning: "FRSC recruitment is free. Ignore shortlist PDFs and camp-verification notices not published by FRSC, and do not pay anybody.",
    nextStep: "Next step: invited candidates should follow the instructions in their official email and portal dashboard.",
    faqs: [
      { question: "Is FRSC recruiting now?", answer: "No. The 2026 application window opened 3 July 2026 for four weeks and is closed. Checked 15 Dec 2026." },
      { question: "Has the FRSC shortlist come out?", answer: "Candidates have been contacted in batches by email and portal, rather than one public PDF list. Check your dashboard and registered email." },
      { question: "How do I check my FRSC status?", answer: "Log in on recruitment.frsc.gov.ng and check dashboard, email and phone messages." },
    ],
  },
  ndlea: {
    checkedDate: "2026-12-15",
    checkedLabel: "Checked 15 Dec 2026",
    headline: "NDLEA is not recruiting now.",
    summary: "No new NDLEA recruitment exercise or application form was announced on the official careers page checked. The NDLEA drug test in late 2026 was for CDCFIB candidates from NSCDC, NIS, NCoS and FFS, it was not recruitment into NDLEA itself, and no payment was required for that test.",
    lastExercise: "No new general NDLEA exercise announced on official careers page checked.",
    officialPortalLabel: "ndlea.gov.ng/careers",
    officialPortalUrl: "https://www.ndlea.gov.ng/careers",
    howToCheck: "Check ndlea.gov.ng/careers and NDLEA verified channels only. CDCFIB candidates check status on recruitment.cdcfib.gov.ng.",
    warning: "Beware fake NDLEA forms and fees. Do not pay anybody for NDLEA recruitment or for the CDCFIB drug integrity test.",
    nextStep: "Next step: wait for an official NDLEA advert on ndlea.gov.ng before applying for anything.",
    faqs: [
      { question: "Is NDLEA recruiting now?", answer: "No new NDLEA exercise was announced on the official careers page checked on 15 Dec 2026." },
      { question: "Is the NDLEA drug test NDLEA recruitment?", answer: "No. That test was for CDCFIB candidates from NSCDC, NIS, NCoS and FFS, and it was free." },
      { question: "Where will real NDLEA recruitment appear?", answer: "On ndlea.gov.ng/careers and NDLEA verified channels." },
    ],
  },
  inec: {
    checkedDate: "2026-12-15",
    checkedLabel: "Checked 15 Dec 2026",
    headline: "INEC ad hoc registration closed 3 Dec 2026.",
    summary: "INEC ad hoc staff registration for the 2027 general elections opened on 18 Sep 2026 on INECPRES and, after extension, closed at 11:59pm on 3 Dec 2026. This was temporary election staff registration, not permanent INEC employment. No confirmed shortlist or training schedule was in the extension announcement checked.",
    lastExercise: "INECPRES ad hoc registration: 18 Sep to 3 Dec 2026 after extension.",
    officialPortalLabel: "pres.inecnigeria.org",
    officialPortalUrl: "https://pres.inecnigeria.org",
    howToCheck: "Applicants should watch pres.inecnigeria.org, inecnigeria.org and their registered email/phone for shortlist or training instructions.",
    warning: "INEC registration is free. Ignore unofficial websites and anybody asking for money for slots or shortlisting.",
    nextStep: "Next step: await official INEC shortlist/training instructions through INECPRES and registered contacts.",
    coverImage: "/blog/inec-ad-hoc-staff-training-shortlist-status-2026.svg",
    coverAlt: "INEC ad hoc staff shortlist and training status guide",
    faqs: [
      { question: "Is INEC recruiting now?", answer: "INEC ad hoc registration closed on 3 Dec 2026 after extension. Checked 15 Dec 2026." },
      { question: "Is INEC ad hoc staff permanent employment?", answer: "No. Ad hoc staff are temporary election personnel, not permanent INEC staff." },
      { question: "How do I check INEC status?", answer: "Watch pres.inecnigeria.org, inecnigeria.org and your registered email/phone." },
    ],
  },
  nnpc: {
    checkedDate: "2026-12-15",
    checkedLabel: "Checked 15 Dec 2026",
    headline: "NNPC recruitment is closed. No new intake announced.",
    summary: "The official NNPC careers portal says application submission is closed. The last Graduate Trainee and Experienced Hire exercise opened in July 2024, closed in August 2024 and was concluded in February 2025. NNPC has warned in 2026 that it is not recruiting and that real recruitment is announced only on its website and verified channels.",
    lastExercise: "Last intake opened July 2024 and concluded February 2025.",
    officialPortalLabel: "careers.nnpcgroup.com",
    officialPortalUrl: "https://careers.nnpcgroup.com",
    howToCheck: "Check careers.nnpcgroup.com and nnpcgroup.com only. Existing candidates use their registered email and portal account.",
    warning: "Fake NNPC adverts are common. NNPC does not charge for forms, tests or appointment letters. Do not pay anybody.",
    nextStep: "Next step: wait for a new official NNPC announcement on nnpcgroup.com before applying.",
    faqs: [
      { question: "Is NNPC recruiting now?", answer: "No. The official careers portal says application submission is closed and no new intake was announced. Checked 15 Dec 2026." },
      { question: "When was the last NNPC recruitment?", answer: "It opened in July 2024, closed in August 2024 and concluded in February 2025." },
      { question: "Where will real NNPC recruitment appear?", answer: "On nnpcgroup.com, careers.nnpcgroup.com and NNPC verified channels only." },
      { question: "Is NNPC recruitment form out?", answer: "No. The official careers portal says application submission is closed and no new intake was announced. Checked 15 Dec 2026." },
      { question: "How do I apply for NNPC recruitment?", answer: "You cannot apply now. When a new intake opens, apply only on careers.nnpcgroup.com." },
    ],
  },
  cbn: {
    checkedDate: "2026-12-15",
    checkedLabel: "Checked 15 Dec 2026",
    headline: "No CBN general recruitment is open.",
    summary: "No CBN general recruitment exercise or open application portal was announced on cbn.gov.ng in checks up to December 2026. A December 2026 FCC meeting discussed equal opportunity in future CBN jobs; it did not announce vacancies, dates or a portal. Genuine CBN notices appear on cbn.gov.ng and verified channels.",
    lastExercise: "No general recruitment window announced in official notices checked.",
    officialPortalLabel: "cbn.gov.ng",
    officialPortalUrl: "https://www.cbn.gov.ng",
    howToCheck: "Type cbn.gov.ng yourself and check press releases, notices and recruitment pages. Do not use WhatsApp links.",
    warning: "Beware fake CBN portals. CBN recruitment is free and the Bank has disowned fake adverts. Do not pay anybody or submit BVN to unofficial sites.",
    nextStep: "Next step: wait for a dated vacancy notice on cbn.gov.ng before applying.",
    faqs: [
      { question: "Is CBN recruiting now?", answer: "No general CBN recruitment was announced on cbn.gov.ng in checks up to 15 Dec 2026." },
      { question: "Did the December FCC meeting open CBN jobs?", answer: "No. It discussed equal opportunity; it announced no vacancies, dates or portal." },
      { question: "Where will real CBN vacancies appear?", answer: "On cbn.gov.ng and CBN verified channels." },
    ],
  },
  icpc: {
    checkedDate: "2026-12-15",
    checkedLabel: "Checked 15 Dec 2026",
    headline: "ICPC is not recruiting now.",
    summary: "No ICPC vacancy notice was found on icpc.gov.ng in checks up to December 2026. ICPC has previously disowned mass-recruitment adverts and said genuine recruitment is announced on its official website, verified handles and national newspapers. The last recruitment notice on its website was from January 2020.",
    lastExercise: "Last website recruitment notice found: January 2020. No current exercise announced.",
    officialPortalLabel: "icpc.gov.ng",
    officialPortalUrl: "https://icpc.gov.ng",
    howToCheck: "Check icpc.gov.ng news/notices and verified ICPC handles. If it is not on the ICPC website, treat it as fake.",
    warning: "Fake ICPC adverts ask for personal details and fees. ICPC recruitment is free; do not pay anybody.",
    nextStep: "Next step: wait for an official ICPC notice on icpc.gov.ng and national newspapers.",
    faqs: [
      { question: "Is ICPC recruiting now?", answer: "No vacancy notice was found on icpc.gov.ng in checks up to 15 Dec 2026." },
      { question: "How will real ICPC recruitment be announced?", answer: "On icpc.gov.ng, verified ICPC handles and national newspapers." },
      { question: "Should I pay for ICPC recruitment?", answer: "No. Fee requests are a scam sign." },
    ],
  },
  nafdac: {
    checkedDate: "2026-12-15",
    checkedLabel: "Checked 15 Dec 2026",
    headline: "NAFDAC says it is not recruiting currently.",
    summary: "NAFDAC's official Working at NAFDAC page states the agency is not recruiting currently, and the agency disowned a viral recruitment notice in February 2026. Future recruitment information will be posted on nafdac.gov.ng, official social media and national newspapers. NAFDAC does not use third parties to advertise posts or collect applications.",
    lastExercise: "No current recruitment exercise announced on official page checked.",
    officialPortalLabel: "nafdac.gov.ng",
    officialPortalUrl: "https://nafdac.gov.ng/about-nafdac/working-at-nafdac/",
    howToCheck: "Check the Working at NAFDAC page on nafdac.gov.ng and verified NAFDAC channels only.",
    warning: "Beware fake NAFDAC forms. Do not send documents or money to third-party websites or individuals.",
    nextStep: "Next step: wait for an official NAFDAC advert on nafdac.gov.ng before applying.",
    faqs: [
      { question: "Is NAFDAC recruiting now?", answer: "No. NAFDAC says it is not recruiting currently. Checked 15 Dec 2026." },
      { question: "Where will real NAFDAC recruitment appear?", answer: "On nafdac.gov.ng, official social media and national newspapers." },
      { question: "Does NAFDAC use third-party recruiters?", answer: "No. NAFDAC says it will not use third parties to advertise posts or source applicants." },
    ],
  },

  wfp: {
    checkedDate: "2026-12-19",
    checkedLabel: "Checked 19 Dec 2026",
    headline: "World Food Programme (WFP) Nigeria roles are open. Next closing date is 27 Dec 2026, others close 31 Dec 2026.",
    summary: "WFP Nigeria roles listed on RecruitmentAlert do not all close on the same day: the next closing date is 27 Dec 2026 and other listed roles close 31 Dec 2026. Check the closing date on the exact role you want before you apply.",
    lastExercise: "Current listed Nigeria roles: next closing 27 Dec 2026, others closing 31 Dec 2026.",
    officialPortalLabel: "wfp.org/careers",
    officialPortalUrl: "https://www.wfp.org/careers",
    howToCheck: "Apply only through the official WFP careers page linked from the exact job listing. Confirm the closing date on that role page.",
    warning: "Applying to WFP is free. Never pay anybody for a WFP form, shortlist, interview or appointment.",
    nextStep: "Next step: apply for the exact role before its own closing date, 27 Dec 2026 for the next closing role and 31 Dec 2026 for the others listed.",
    applicationsOpen: true,
    feeAnswer: "Applying to the World Food Programme (WFP) is free. Never pay anybody for a WFP application, shortlist, interview or appointment.",
    faqs: [
      { question: "When do WFP Nigeria roles close?", answer: "The next listed role closes 27 Dec 2026 and other listed roles close 31 Dec 2026. Checked 19 Dec 2026. Confirm the date on the exact role page." },
      { question: "Is applying to WFP free?", answer: "Yes. Applying to WFP is free. Never pay anybody for a form, shortlist or appointment." },
      { question: "Where do I apply for WFP jobs?", answer: "Through the official WFP careers page linked from the exact job listing." },
    ],
  },
  unizik: {
    checkedDate: "2026-12-20",
    checkedLabel: "Checked 20 Dec 2026",
    headline: "Nnamdi Azikiwe University, Awka (UNIZIK) applications are open: 381 roles, closing 29 Jan 2027.",
    summary: "UNIZIK lists 381 open roles, academic and non-teaching, on its official careers portal. Registration is open and applications close 29 Jan 2027.",
    lastExercise: "381 open roles listed; deadline 29 Jan 2027. Registration was paused when checked 18 Dec 2026 and open when checked 19 Dec 2026.",
    officialPortalLabel: "careers.unizik.edu.ng",
    officialPortalUrl: "https://careers.unizik.edu.ng/roles",
    howToCheck: "Apply on careers.unizik.edu.ng: create your account, build your Primary CV, complete NIN verification, then submit for the exact role that matches your discipline.",
    warning: "The portal states no application fee. Do not pay anybody to register for you.",
    nextStep: "Next step: apply on the official UNIZIK careers portal before 29 Jan 2027, or sign up for a free UNIZIK alert on RecruitmentAlert.",
    applicationsOpen: true,
    seoTitle: "UNIZIK Recruitment 2026 Portal: 381 Roles, Closing Date 29 Jan 2027 | RecruitmentAlert",
    seoDescription: "UNIZIK recruitment 2026 portal is open for 381 roles. Closing date 29 Jan 2027. How to apply, documents to prepare and shortlist updates. Checked 20 Dec 2026.",
    guideLinks: [
      { slug: "documents-to-prepare-before-government-recruitment", label: "Documents to prepare before government recruitment" },
      { slug: "what-happens-after-you-apply-government-recruitment", label: "What happens after you apply: shortlist and screening" },
    ],
    feeAnswer: "Applying to Nnamdi Azikiwe University, Awka (UNIZIK) is free. The official portal states no application fee, so never pay anybody to register for you.",
    faqs: [
      { question: "Is UNIZIK recruiting now?", answer: "Yes. 381 roles are open on the official careers portal, closing 29 Jan 2027. Checked 20 Dec 2026." },
      { question: "How many UNIZIK roles are open?", answer: "381 open roles, academic and non-teaching." },
      { question: "When does UNIZIK recruitment close?", answer: "29 Jan 2027, as listed on the official portal." },
      { question: "How do I apply for UNIZIK recruitment 2026?", answer: "Apply on careers.unizik.edu.ng: create your account, build your Primary CV, complete NIN verification, then submit for the exact academic or non-teaching role that matches your discipline before 29 Jan 2027." },
      { question: "Who can apply for UNIZIK recruitment?", answer: "Candidates who meet the requirements of one of the 381 listed academic or non-teaching roles. Check the exact role on the official portal before applying." },
    ],
  },
  unicef: {
    checkedDate: "2026-12-19",
    checkedLabel: "Checked 19 Dec 2026",
    headline: "United Nations Children's Fund (UNICEF) vacancies: check the official careers page for current roles and closing dates.",
    summary: "UNICEF is a United Nations agency, not a Nigerian government agency. Current vacancies and their closing dates are listed on the official UNICEF careers page.",
    lastExercise: "See the official UNICEF careers page for current vacancies and closing dates.",
    officialPortalLabel: "jobs.unicef.org",
    officialPortalUrl: "https://jobs.unicef.org",
    howToCheck: "Apply only through jobs.unicef.org and confirm the closing date on the exact vacancy page.",
    warning: "Applying to UNICEF is free. Never pay anybody for a UNICEF form, shortlist, interview or appointment.",
    nextStep: "Next step: check jobs.unicef.org for a current vacancy that matches you, or sign up for a free UNICEF alert on RecruitmentAlert.",
    feeAnswer: "Applying to the United Nations Children's Fund (UNICEF) is free. Never pay anybody for a UNICEF application, shortlist, interview or appointment.",
    faqs: [
      { question: "Is applying to UNICEF free?", answer: "Yes. Applying to UNICEF is free. Never pay anybody for a form, shortlist or appointment." },
      { question: "Where do I apply for UNICEF jobs?", answer: "Through the official UNICEF careers page, jobs.unicef.org." },
      { question: "Is UNICEF a Nigerian government agency?", answer: "No. UNICEF is a United Nations agency." },
    ],
  },
  unops: {
    checkedDate: "2026-12-19",
    checkedLabel: "Checked 19 Dec 2026",
    headline: "United Nations Office for Project Services (UNOPS) vacancies: check the official jobs page for current roles and closing dates.",
    summary: "UNOPS is a United Nations organisation, not a Nigerian government agency. Current vacancies and their closing dates are listed on the official UNOPS jobs page.",
    lastExercise: "See the official UNOPS jobs page for current vacancies and closing dates.",
    officialPortalLabel: "jobs.unops.org",
    officialPortalUrl: "https://jobs.unops.org",
    howToCheck: "Apply only through jobs.unops.org and confirm the closing date on the exact vacancy page.",
    warning: "Applying to UNOPS is free. Never pay anybody for a UNOPS form, shortlist, interview or appointment.",
    nextStep: "Next step: check jobs.unops.org for a current vacancy that matches you, or sign up for a free UNOPS alert on RecruitmentAlert.",
    feeAnswer: "Applying to the United Nations Office for Project Services (UNOPS) is free. Never pay anybody for a UNOPS application, shortlist, interview or appointment.",
    faqs: [
      { question: "Is applying to UNOPS free?", answer: "Yes. Applying to UNOPS is free. Never pay anybody for a form, shortlist or appointment." },
      { question: "Where do I apply for UNOPS jobs?", answer: "Through the official UNOPS jobs page, jobs.unops.org." },
      { question: "Is UNOPS a Nigerian government agency?", answer: "No. UNOPS is a United Nations organisation." },
    ],
  },
  ipa: {
    checkedDate: "2026-12-19",
    checkedLabel: "Checked 19 Dec 2026",
    headline: "Innovations for Poverty Action (IPA) vacancies: check the official careers page for current roles and closing dates.",
    summary: "IPA is a research organisation, not a Nigerian government agency. Current vacancies and their closing dates are listed on the official IPA careers page linked from the exact job listing.",
    lastExercise: "See the official IPA careers page for current vacancies and closing dates.",
    officialPortalLabel: "poverty-action.org",
    officialPortalUrl: "https://poverty-action.org",
    howToCheck: "Apply only through the official IPA careers page linked from the exact job listing, and confirm the closing date on that vacancy page.",
    warning: "Applying to IPA is free. Never pay anybody for an IPA form, shortlist, interview or appointment.",
    nextStep: "Next step: check the official IPA careers page for a current vacancy that matches you, or sign up for a free IPA alert on RecruitmentAlert.",
    feeAnswer: "Applying to Innovations for Poverty Action (IPA) is free. Never pay anybody for an IPA application, shortlist, interview or appointment.",
    faqs: [
      { question: "Is applying to IPA free?", answer: "Yes. Applying to IPA is free. Never pay anybody for a form, shortlist or appointment." },
      { question: "Where do I apply for IPA jobs?", answer: "Through the official IPA careers page linked from the exact job listing." },
      { question: "Is IPA a Nigerian government agency?", answer: "No. IPA is a research organisation." },
    ],
  },

  adsphcda: {
    checkedDate: "2026-12-20",
    checkedLabel: "Checked 20 Dec 2026",
    headline: "ADSPHCDA interview shortlist is out. Interviews run 21 to 23 December 2026.",
    summary: "Applications for the Adamawa State Primary Health Care Development Agency community-level health workforce recruitment closed on 18 December 2026. The official portal now shows the interview shortlist by LGA. Interviews run Monday 21, Tuesday 22 and Wednesday 23 December 2026 at ADSPHCDA Headquarters, Kofare Layout, Jimeta, Yola. Shortlisted candidates must log in, print their interview invitation slip, and come on their own LGA day with the slip, NIN slip and originals of all uploaded documents.",
    lastExercise: "Applications 14 to 18 Dec 2026. Interview shortlist out. Interviews 21 to 23 Dec 2026 by LGA.",
    officialPortalLabel: "recruitment.adsphcda.org.ng",
    officialPortalUrl: "https://recruitment.adsphcda.org.ng",
    howToCheck: "Open recruitment.adsphcda.org.ng, choose your LGA of origin and find your Application ID in its list, or log in and check your status. If shortlisted, print your interview invitation slip; it shows your day and time.",
    warning: "Recruitment is free. No one is authorised to collect money on behalf of the Agency. Do not pay anybody for shortlisting, interview or appointment.",
    nextStep: "Next step: check your Application ID today, print your slip, and attend only on your LGA day, 21, 22 or 23 December 2026, at ADSPHCDA Headquarters, Kofare Layout, Jimeta, Yola.",
    seoTitle: "ADSPHCDA Shortlist 2026: Interview Dates, Venue and How to Check | RecruitmentAlert",
    seoDescription: "ADSPHCDA shortlist 2026 is out. Interviews 21 to 23 December 2026 by LGA at Jimeta, Yola. How to check your Application ID, print your invitation slip and what to bring. Checked 20 Dec 2026.",
    coverImage: "/blog/adsphcda-shortlist-interview-dates-2026.svg",
    coverAlt: "Nigerian community health workers arriving for an interview",
    keyDates: [
      { label: "Applications closed", value: "18 Dec 2026" },
      { label: "Interview Day 1", value: "Mon 21 Dec 2026", note: "By LGA of origin" },
      { label: "Interview Day 2", value: "Tue 22 Dec 2026", note: "By LGA of origin" },
      { label: "Interview Day 3", value: "Wed 23 Dec 2026", note: "By LGA of origin" },
    ],
    steps: [
      "Open the official portal and choose your LGA of origin.",
      "Find your Application ID in the LGA list, or log in and check your status.",
      "Print your interview invitation slip. It shows your day and time.",
      "Come on your own LGA day with the slip, your NIN slip and originals of all uploaded documents.",
    ],
    faqs: [
      { question: "Is ADSPHCDA recruiting now?", answer: "No new applications are open. Applications closed on 18 Dec 2026 and the interview shortlist is now out. Checked 20 Dec 2026." },
      { question: "Has the ADSPHCDA shortlist come out?", answer: "Yes. The official portal lists shortlisted Application IDs by LGA, with interviews on 21, 22 and 23 Dec 2026." },
      { question: "Where are ADSPHCDA interviews holding?", answer: "ADSPHCDA Headquarters, Kofare Layout, Jimeta, Yola. Come only on your own LGA day; your slip shows your day and time." },
      { question: "What should shortlisted candidates bring?", answer: "Printed interview invitation slip, NIN slip and the originals of all documents uploaded during application." },
      { question: "How do I check the ADSPHCDA shortlist?", answer: "Open recruitment.adsphcda.org.ng, choose your LGA of origin and find your Application ID, or log in and check your status. If shortlisted, print your interview invitation slip for your LGA day." },
    ],
  },
  ogunteach: {
    checkedDate: "2026-12-20",
    checkedLabel: "Checked 20 Dec 2026",
    headline: "OgunTEACh applications are open for teaching interns, closing 28 Dec 2026.",
    summary: "Ogun State Teaching Experience Acquisition Channel (OgunTEACh) is recruiting teaching interns for public primary and secondary schools and government technical colleges. The official OGSERA portal is open for new accounts and returning applicants. Applications close 28 Dec 2026.",
    lastExercise: "Current exercise closes 28 Dec 2026. No shortlist date is stated in the checked advert.",
    officialPortalLabel: "ogsera.ogunstate.gov.ng",
    officialPortalUrl: "https://ogsera.ogunstate.gov.ng/ogun_teach",
    howToCheck: "Open the official OGSERA OgunTEACh page, create a new account or sign in, complete the application and keep your reference. Current serving OgunTEACh interns should not apply for this exercise.",
    warning: "Do not pay anybody for OgunTEACh registration, shortlisting or placement. Use only the official Ogun State portal.",
    nextStep: "Next step: apply on the official portal before 28 Dec 2026, or save a free OgunTEACh alert below for shortlist updates.",
    applicationsOpen: true,
    seoTitle: "OgunTEACh Recruitment 2026 Portal: Closing Date 28 Dec, How to Apply | RecruitmentAlert",
    seoDescription: "OgunTEACh recruitment 2026 portal is open for teaching interns in Ogun public schools. Closing date 28 Dec 2026. Who can apply, how to apply and shortlist updates.",
    guideLinks: [
      { slug: "documents-to-prepare-before-government-recruitment", label: "Documents to prepare before government recruitment" },
      { slug: "what-happens-after-you-apply-government-recruitment", label: "What happens after you apply: shortlist and screening" },
    ],
    faqs: [
      { question: "Is OgunTEACh recruiting now?", answer: "Yes. The official portal is open for teaching interns, closing 28 Dec 2026. Checked 20 Dec 2026." },
      { question: "When does OgunTEACh recruitment close?", answer: "28 Dec 2026. Submit before the closing date and keep your application reference." },
      { question: "Has the OgunTEACh shortlist come out?", answer: "No shortlist date is stated in the checked advert. Watch the official portal and RecruitmentAlert alerts." },
      { question: "Who can apply for OgunTEACh?", answer: "Candidates with NCE, B.Ed, or B.Sc/B.A with PGDE or equivalent teaching qualification, ready for a two-year teaching internship. Current serving OgunTEACh interns should not apply." },
      { question: "How do I apply for OgunTEACh recruitment 2026?", answer: "Open the official OGSERA OgunTEACh portal, create a new account or sign in, complete the application before 28 Dec 2026 and keep your reference." },
    ],
  },
  mouau: {
    checkedDate: "2026-12-20",
    checkedLabel: "Checked 20 Dec 2026",
    headline: "MOUAU applications are open, closing 20 Jan 2027.",
    summary: "Michael Okpara University of Agriculture, Umudike (MOUAU) lists academic and non-teaching vacancies. The official vacancies page explains sign up, mailbox activation, vacancy selection and keeping your Application ID. Applications close 20 Jan 2027.",
    lastExercise: "Current vacancies close 20 Jan 2027. No shortlist date is stated in the checked advert.",
    officialPortalLabel: "mouau.edu.ng",
    officialPortalUrl: "https://mouau.edu.ng/vacancies/",
    howToCheck: "Open the official MOUAU vacancies page, sign up, activate your account from your mailbox, log in, choose the exact vacancy, apply and keep your Application ID.",
    warning: "Do not pay anybody for MOUAU registration, shortlisting or appointment. Use only the official university site.",
    nextStep: "Next step: apply for the exact vacancy before 20 Jan 2027, or save a free MOUAU alert below for shortlist updates.",
    applicationsOpen: true,
    seoTitle: "MOUAU Recruitment 2026 Portal: Closing Date 20 Jan 2027, How to Apply | RecruitmentAlert",
    seoDescription: "MOUAU recruitment 2026 portal lists academic and non-teaching vacancies at Umudike. Closing date 20 Jan 2027. How to apply and shortlist updates. Checked 20 Dec 2026.",
    guideLinks: [
      { slug: "documents-to-prepare-before-government-recruitment", label: "Documents to prepare before government recruitment" },
      { slug: "what-happens-after-you-apply-government-recruitment", label: "What happens after you apply: shortlist and screening" },
    ],
    faqs: [
      { question: "Is MOUAU recruiting now?", answer: "Yes. Academic and non-teaching vacancies are open, closing 20 Jan 2027. Checked 20 Dec 2026." },
      { question: "When does MOUAU recruitment close?", answer: "20 Jan 2027. Keep your Application ID after submitting." },
      { question: "Has the MOUAU shortlist come out?", answer: "No shortlist date is stated in the checked advert. Watch the official university site and RecruitmentAlert alerts." },
      { question: "How do I apply for MOUAU recruitment 2026?", answer: "Open the official MOUAU vacancies page, sign up, activate your account from your mailbox, log in, choose the exact vacancy, apply before 20 Jan 2027 and keep your Application ID." },
    ],
  },
  asceta: {
    checkedDate: "2026-12-20",
    checkedLabel: "Checked 20 Dec 2026",
    headline: "ASCETA supplementary recruitment closed 18 Dec 2026.",
    summary: "Abia State College of Education (Technical), Arochukwu supplementary recruitment for academic and non-teaching staff closed on 18 Dec 2026, the deadline stated on the official portal. No shortlist date is stated in the checked advert.",
    lastExercise: "Supplementary recruitment deadline was 18 Dec 2026. Shortlist date not stated in the checked advert.",
    officialPortalLabel: "asceta.edu.ng",
    officialPortalUrl: "https://asceta.edu.ng/recruitment/apply",
    howToCheck: "Check only the official ASCETA site for any shortlist or screening notice. Do not use a form link shared by an agent after the deadline.",
    warning: "Do not pay anybody for ASCETA shortlisting, screening or appointment after applications have closed.",
    nextStep: "Next step: save a free ASCETA alert below and watch the official college site for shortlist updates.",
    seoTitle: "ASCETA Recruitment 2026 Closed: Shortlist Status and Updates | RecruitmentAlert",
    seoDescription: "ASCETA supplementary recruitment 2026 closed 18 Dec 2026. No shortlist date is stated in the checked advert. See positions, requirements and where to watch for updates.",
    guideLinks: [
      { slug: "what-happens-after-you-apply-government-recruitment", label: "What happens after you apply: shortlist and screening" },
    ],
    faqs: [
      { question: "Is ASCETA recruiting now?", answer: "No. The supplementary recruitment deadline was 18 Dec 2026, checked 20 Dec 2026." },
      { question: "Has the ASCETA shortlist come out?", answer: "No shortlist date is stated in the checked advert. Watch the official college site and RecruitmentAlert alerts." },
      { question: "Where do I check ASCETA updates?", answer: "Only on the official ASCETA site linked on this page. Do not pay an agent for shortlist information." },
    ],
  },
  fuek: {
    checkedDate: "2026-12-20",
    checkedLabel: "Checked 20 Dec 2026",
    headline: "FUEK Kontagora applications are open by paper submission, closing 18 Jan 2027.",
    summary: "Federal University of Education, Kontagora is recruiting academic and non-teaching staff. This is a paper application only, with no online portal. Applications close 18 Jan 2027, six weeks from the 7 Dec 2026 advert.",
    lastExercise: "Advert posted 7 Dec 2026. Paper applications close 18 Jan 2027. No shortlist date is stated in the checked advert.",
    officialPortalLabel: "fcc.gov.ng",
    officialPortalUrl: "https://fcc.gov.ng/job-listings/federal-university-of-education-kontagora-p-m-b-39-kontagora-niger-state/",
    howToCheck: "Read the official advert, prepare 15 hard copies of your application, CV and certificates with 3 referee reports, and send the package to the Registrar address in the advert before 18 Jan 2027.",
    warning: "There is no online portal for this recruitment. Do not pay anybody or submit your details on a look-alike portal.",
    nextStep: "Next step: send your paper application before 18 Jan 2027, or save a free alert below for shortlist updates.",
    applicationsOpen: true,
    seoTitle: "FUEK Kontagora Recruitment 2026: Closing Date 18 Jan 2027, How to Apply | RecruitmentAlert",
    seoDescription: "Federal University of Education Kontagora recruitment 2026 is paper application only. Closing date 18 Jan 2027. Positions, copies required and where to send your application.",
    guideLinks: [
      { slug: "documents-to-prepare-before-government-recruitment", label: "Documents to prepare before government recruitment" },
      { slug: "official-gov-ng-recruitment-portals-the-verified-list-for-2026", label: "Official Nigerian government recruitment portals" },
    ],
    faqs: [
      { question: "Is FUEK Kontagora recruiting now?", answer: "Yes. Academic and non-teaching staff applications are open by paper submission, closing 18 Jan 2027." },
      { question: "Is there an online portal for FUEK recruitment?", answer: "No. This recruitment is paper application only." },
      { question: "Has the FUEK shortlist come out?", answer: "No shortlist date is stated in the checked advert. Watch RecruitmentAlert alerts and official notices." },
    ],
  },
  nasims: {
    checkedDate: "2026-12-22",
    checkedLabel: "Checked 22 Dec 2026",
    headline: "NASIMS N-Power registration is not open. No Batch D announced.",
    summary: "No new N-Power application window is open. NSIPA has not announced a Batch D intake or a closing date. NASIMS was the portal used by earlier N-Power beneficiaries. Any Batch D form circulating without a dated NSIPA notice is not official.",
    lastExercise: "Batch C was the last large intake. No new batch announced, checked 22 Dec 2026.",
    officialPortalLabel: "nsipa.gov.ng",
    officialPortalUrl: "https://nsipa.gov.ng",
    howToCheck: "Check nsipa.gov.ng for a dated application notice before you apply for anything. Earlier beneficiaries should use only official government addresses for their records.",
    warning: "Do not pay anybody for N-Power registration, reactivation or Batch D form. Do not enter your password or BVN on unofficial sites.",
    nextStep: "Next step: wait for a dated NSIPA notice on nsipa.gov.ng. There is no deadline because no application window is open.",
    faqs: [
      { question: "Is NASIMS N-Power registration open now?", answer: "No. No new N-Power application window is open and NSIPA has not announced Batch D. Checked 22 Dec 2026." },
      { question: "How do I apply for N-Power Batch D?", answer: "You cannot apply yet because Batch D has not been announced by NSIPA. Wait for a dated notice on nsipa.gov.ng, then follow only the official link in that notice." },
      { question: "What is the NASIMS closing date?", answer: "There is no closing date because no application window is open. Any deadline shared without an NSIPA notice is not official." },
      { question: "When will NASIMS open the portal for 2026?", answer: "No opening date has been announced. Check nsipa.gov.ng for official news." },
    ],
  },
  "kaduna-subeb": {
    checkedDate: "2026-12-21",
    checkedLabel: "Checked 21 Dec 2026",
    headline: "Kaduna SUBEB recruitment is open now, closes Sunday 3 Jan 2027.",
    summary: "Kaduna State Universal Basic Education Board (Kaduna SUBEB) recruitment opened Monday 21 December 2026 and closes Sunday 3 January 2027 at 11:59 p.m. (14-day window). Vacancies cover Assistant Education Officer (GL07, NCE), Education Officer II (GL08, B.Ed. + NYSC) and Education Officer I (GL09, M.Ed. + NYSC). Applicants across all three grades must be 40 years of age or below and computer literate.",
    lastExercise: "Checked 21 Dec 2026: portal opened 21 Dec 2026 at 12:00 a.m. and closes 3 Jan 2027 at 11:59 p.m. Age limit is 40 years or below for all grades (GL07, GL08 and GL09).",
    officialPortalLabel: "portal.subeb.kdsg.gov.ng",
    officialPortalUrl: "https://portal.subeb.kdsg.gov.ng",
    howToCheck: "Apply now only at portal.subeb.kdsg.gov.ng. Prepare NCE (GL07), B.Ed. + NYSC (GL08) or M.Ed. + NYSC (GL09), TRCN (advantage), evidence of computer literacy, valid ID, phone number and email.",
    warning: "Application is free. Do not pay anybody for a slot, form, shortlist or posting. Do not apply on any other website.",
    nextStep: "Next step: prepare your NCE, B.Ed. or M.Ed., NYSC certificate (GL08/GL09), TRCN certificate if you have it, computer literacy evidence and ID now, then apply on portal.subeb.kdsg.gov.ng before 3 Jan 2027.",
    seoTitle: "Kaduna SUBEB Recruitment 2026 Portal: Open Now, Closes 3 Jan 2027 | RecruitmentAlert",
    seoDescription: "Kaduna SUBEB recruitment 2026 is open now and closes Sunday 3 January 2027. Age limit 40 or below for GL07, GL08 and GL09. Requirements and official portal: portal.subeb.kdsg.gov.ng.",
    coverImage: "/blog/kaduna-subeb-recruitment-2026-opens-21-december.svg",
    coverAlt: "Nigerian teachers preparing documents for Kaduna SUBEB 2026 recruitment",
    keyDates: [
      { label: "Portal opens", value: "21 Dec 2026", note: "Monday at 12:00 a.m." },
      { label: "Portal closes", value: "3 Jan 2027", note: "Sunday at 11:59 p.m." },
      { label: "Application window", value: "14 days", note: "21 Dec 2026 to 3 Jan 2027" },
      { label: "Age limit (all grades)", value: "40 or below", note: "GL07, GL08 and GL09" },
    ],
    fees: [
      { label: "Application form", value: "Free" },
      { label: "TRCN certificate", value: "Advantage only" },
      { label: "Agent / paid slot", value: "Scam. Do not pay" },
    ],
    officialLinks: [
      { label: "portal.subeb.kdsg.gov.ng", url: "https://portal.subeb.kdsg.gov.ng", note: "Official Kaduna SUBEB recruitment portal" },
    ],
    steps: [
      "Confirm you are 40 years of age or below and computer literate (applies to GL07, GL08 and GL09).",
      "Prepare NCE (GL07), B.Ed. + NYSC (GL08) or M.Ed. + NYSC (GL09), plus TRCN if you have it.",
      "Prepare evidence of computer literacy, valid means of identification, active phone number and email address.",
      "Open portal.subeb.kdsg.gov.ng and apply directly before Sunday 3 January 2027.",
    ],
    guideLinks: [
      { slug: "kaduna-subeb-recruitment-2026-opens-21-december", label: "Kaduna SUBEB recruitment 2026: opens 21 Dec, closes 3 Jan (full requirements)" },
      { slug: "documents-to-prepare-before-government-recruitment", label: "Documents to prepare before government recruitment" },
    ],
    faqs: [
      { question: "When does Kaduna SUBEB recruitment open and close?", answer: "The official portal (portal.subeb.kdsg.gov.ng) opened Monday 21 December 2026 and closes Sunday 3 January 2027 at 11:59 p.m. (14 days)." },
      { question: "What is the Kaduna SUBEB recruitment age limit?", answer: "Applicants must be 40 years of age or below across all three grades: Assistant Education Officer (GL07), Education Officer II (GL08) and Education Officer I (GL09)." },
      { question: "What qualifications do GL07, GL08 and GL09 require?", answer: "Assistant Education Officer (GL07) requires NCE; Education Officer II (GL08) requires B.Ed. and NYSC discharge certificate; Education Officer I (GL09) requires M.Ed. and NYSC discharge certificate. All grades require computer literacy, and TRCN is an added advantage." },
      { question: "What is the official Kaduna SUBEB portal and is it free?", answer: "Apply only on https://portal.subeb.kdsg.gov.ng, open now until 3 January 2027. Application is free; never pay anybody for a form, slot or shortlist." },
      { question: "How do I apply for Kaduna SUBEB recruitment 2026?", answer: "Confirm you are 40 or below and computer literate, prepare your NCE, B.Ed. or M.Ed. and NYSC certificate where required, then apply on portal.subeb.kdsg.gov.ng before 3 Jan 2027." },
    ],
  },
};

export function getAgencyStatusUpdate(slug: string | null | undefined): AgencyStatusUpdate | null {
  if (!slug) return null;
  return AGENCY_STATUS_UPDATES[slug.toLowerCase()] ?? null;
}

// Related checked status pages, for internal linking between agency
// hubs that readers compare (the CDCFIB services share one exercise;
// the armed forces intakes are searched together). Only slugs with a
// checked status update above belong here.
const RELATED_STATUS_SLUGS: Record<string, string[]> = {
  cdcfib: ["nis", "nscdc", "ffs", "ncos"],
  nis: ["cdcfib", "nscdc", "ffs", "ncos"],
  nscdc: ["cdcfib", "nis", "ffs", "ncos"],
  ffs: ["cdcfib", "nis", "nscdc", "ncos"],
  ncos: ["cdcfib", "nis", "nscdc", "ffs"],
  psc: ["npf", "cdcfib", "frsc"],
  npf: ["psc", "cdcfib", "frsc"],
  army: ["navy", "naf", "nda"],
  navy: ["army", "naf", "nda"],
  naf: ["army", "navy", "nda"],
  nda: ["army", "navy", "naf"],
  efcc: ["icpc", "ndlea", "ncs"],
  icpc: ["efcc", "ndlea", "fcsc"],
  ndlea: ["efcc", "icpc", "cdcfib"],
  ncs: ["nis", "efcc", "frsc"],
  frsc: ["npf", "cdcfib", "ncs"],
  jamb: ["inec", "fcsc", "nimc"],
  nysc: ["jamb", "fcsc", "nimc"],
  fcsc: ["inec", "nimc", "nafdac"],
  inec: ["fcsc", "nimc", "npf"],
  nimc: ["fcsc", "inec", "nafdac"],
  nafdac: ["nimc", "fcsc", "ndlea"],
  nnpc: ["cbn", "ncs", "fcsc"],
  cbn: ["nnpc", "fcsc", "nimc"],
  unizik: ["mouau", "ogunteach", "adsphcda", "kaduna-subeb", "fuek", "npf", "nasims", "efcc", "nnpc", "fcsc"],
  mouau: ["unizik", "ogunteach", "adsphcda", "kaduna-subeb", "fuek", "npf", "nasims", "efcc", "nnpc", "fcsc"],
  ogunteach: ["kaduna-subeb", "unizik", "mouau", "fuek", "asceta"],
  "kaduna-subeb": ["ogunteach", "unizik", "mouau", "fuek"],
  asceta: ["unizik", "mouau", "fuek", "ogunteach"],
  fuek: ["unizik", "mouau", "ogunteach", "kaduna-subeb"],
  adsphcda: ["kaduna-subeb", "unizik", "mouau", "ogunteach", "fuek"],
  nasims: ["fcsc", "npf", "efcc", "nnpc"],
};

const STATUS_LINK_LABELS: Record<string, string> = {
  jamb: "Joint Admissions and Matriculation Board (JAMB)",
  nysc: "National Youth Service Corps (NYSC)",
  efcc: "Economic and Financial Crimes Commission (EFCC)",
  ncs: "Customs (NCS)",
  navy: "Nigerian Navy",
  army: "Nigerian Army",
  naf: "Air Force (NAF)",
  psc: "Police Service Commission",
  npf: "Nigeria Police (NPF)",
  nimc: "National Identity Management Commission (NIMC)",
  nda: "Nigerian Defence Academy (NDA)",
  fcsc: "Federal Civil Service Commission (FCSC)",
  cdcfib: "Civil Defence, Correctional, Fire and Immigration Services Board (CDCFIB)",
  nis: "Immigration (NIS)",
  nscdc: "Civil Defence (NSCDC)",
  ffs: "Fire Service (FFS)",
  ncos: "Correctional Service (NCoS)",
  frsc: "Federal Road Safety Corps (FRSC)",
  ndlea: "National Drug Law Enforcement Agency (NDLEA)",
  inec: "Independent National Electoral Commission (INEC)",
  nnpc: "Nigerian National Petroleum Company Limited (NNPC)",
  cbn: "Central Bank of Nigeria (CBN)",
  icpc: "Independent Corrupt Practices and Other Related Offences Commission (ICPC)",
  nafdac: "National Agency for Food and Drug Administration and Control (NAFDAC)",
  fmi: "Federal Ministry of Interior (FMI)",
  fmf: "Federal Ministry of Finance (FMF)",
  wfp: "World Food Programme (WFP)",
  unizik: "Nnamdi Azikiwe University, Awka (UNIZIK)",
  unicef: "United Nations Children's Fund (UNICEF)",
  unops: "United Nations Office for Project Services (UNOPS)",
  ipa: "Innovations for Poverty Action (IPA)",
  ogunteach: "OgunTEACh recruitment 2026 portal, closing date and how to apply",
  mouau: "MOUAU recruitment 2026 portal, closing date and how to apply",
  asceta: "Abia State College of Education (Technical), Arochukwu (ASCETA)",
  fuek: "Federal University of Education, Kontagora (FUEK)",
  adsphcda: "ADSPHCDA shortlist 2026, interview dates and how to check",
  nasims: "NASIMS N-Power registration status, Batch D and official portal",
  "kaduna-subeb": "Kaduna SUBEB recruitment 2026 portal, age limit and how to apply",
};

export const AGENCY_STATUS_UPDATE_ENTRIES: Readonly<Record<string, AgencyStatusUpdate>> =
  AGENCY_STATUS_UPDATES;

export const RELATED_AGENCY_STATUS_SLUGS: Readonly<Record<string, string[]>> =
  RELATED_STATUS_SLUGS;

export const AGENCY_STATUS_LINK_LABELS: Readonly<Record<string, string>> =
  STATUS_LINK_LABELS;

export function getRelatedAgencyStatusLinks(
  slug: string | null | undefined,
): { slug: string; label: string }[] {
  if (!slug) return [];
  const key = slug.toLowerCase();
  return (RELATED_STATUS_SLUGS[key] ?? [])
    .filter((related) => related !== key && getAgencyStatusUpdate(related))
    .map((related) => ({
      slug: related,
      label: `${STATUS_LINK_LABELS[related] ?? related.toUpperCase()} recruitment status`,
    }));
}

// Checked status hubs with no agency record in the database yet.
// The agency route uses this to render the hub instead of a 404.
export const STATIC_AGENCY_FALLBACKS: Record<string, { name: string; acronym: string; description: string; category: string; portalUrl: string }> = {
  nasims: {
    name: "National Social Investment Management System (NASIMS)",
    acronym: "NASIMS",
    description: "NASIMS was the portal used by earlier N-Power beneficiaries. No new N-Power application window is open and NSIPA has not announced Batch D.",
    category: "Federal Government",
    portalUrl: "https://nsipa.gov.ng",
  },
};
