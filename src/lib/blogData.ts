import { formatReadTime } from "./readTime";

export interface BlogPost {
  id?: number;
  slug: string;
  title: string;
  excerpt: string;
  date?: string;
  published_date?: string;
  created_at?: string;
  updated_at?: string;
  readTime?: string;
  author: string;
  category: "recruitment" | "tech" | string;
  category_display?: string;
  content: string;
  body?: string;
  meta_description?: string;
  // Optional cover image URL. blog_posts has no cover column yet; the
  // field is wired end-to-end so a real cover drops in with no redesign.
  cover_image?: string;
}

export const blogPosts: BlogPost[] = [
  {
    slug: "nysc-name-not-found-on-senate-list-what-to-do",
    title: "NYSC name not found on senate list: what to do",
    excerpt: "If your name is not found on the NYSC senate list, NYSC official FAQ says contact your institution. Check your matriculation number first, then go to your Student Affairs office. Do not pay an agent.",
    date: "21 December 2026",
    published_date: "2026-12-21T15:00:00Z",
    author: "Shamsuddeen Yusuf",
    category: "recruitment",
    category_display: "Recruitment Guides",
    meta_description: "NYSC name not found on senate list: official NYSC FAQ says contact your institution. Check matriculation number, Student Affairs steps, and what is not confirmed. Checked 21 December 2026.",
    content: `You checked the NYSC senate list and your name is not there. Do not panic, and do not pay anybody.

We checked the official NYSC FAQ on 21 December 2026. For "Name not found on Senate list", NYSC says: contact your institution.

### Why your name may not show

For locally trained graduates, only names on the Senate or Academic Board approved result list submitted by their institution can register on the NYSC portal. That is the official NYSC rule.

So if your name is missing, the first place to fix it is your school, not an agent and not a cyber cafe.

### What to do, step by step

1. Check again with your correct institution matriculation number. NYSC says locally trained graduates must use the correct matriculation number to register. One wrong digit can hide your record.
2. Confirm your details are correct as uploaded on the NYSC portal senate list verification page, linked at the end of this page.
3. If your name is still not found, go to your institution Student Affairs office. This is the official NYSC instruction.
4. Ask Student Affairs three questions: Was my name on the approved result list sent to NYSC? Was it uploaded correctly? What correction or revalidation list will my name go on?
5. Keep evidence of your visit: date, officer name if given, and any form or letter you submitted.
6. Check the senate list again after your institution confirms a correction or a new upload. Do not create multiple accounts while you wait.

### Related portal errors

NYSC official FAQ gives the same instruction for "Matriculation/Jamb Number Already Exist": contact your institution.

Name spelling correction is different. After registration, NYSC allows correction of name spelling mistakes from your dashboard, but NYSC does not approve addition or removal of names. A missing name is an institution list problem, not a spelling correction.

### What is not confirmed

- NYSC has not published a date when your name will appear. Any date an agent gives you is not confirmed.
- No agent can add your name to the senate list. The list comes from your institution.
- Registration is closed right now, checked 20 December 2026. No batch is open. See our [NYSC hub](/agencies/nysc) for the current status.

### Warning

Do not pay anybody for mobilisation, senate list addition, call-up letter or preferred posting. Never register by proxy and never send your portal password to an agent.

### Frequently asked questions

**My name is not on the NYSC senate list. Who do I contact?**
Your institution. NYSC official FAQ lists "Name not found on Senate list" under contact your institution.

**Can NYSC add my name directly?**
The official rule is that only names on the approved list submitted by the institution can register. Start with your Student Affairs office.

**I used the wrong matriculation number. What now?**
Check again with the correct matriculation number first. If it still fails, contact your institution.

**Should I create another account?**
No. Do not create multiple accounts. Fix the senate list record through your institution first.

**When will my name appear?**
Not confirmed. It depends on your institution correcting or uploading the list. Check only the official portal.

### Official links

- [NYSC FAQ](https://nysc.gov.ng/faq.html)
- [NYSC senate list verification](https://portal.nysc.org.ng/nysc2/VerifySenateLists.aspx)
- [NYSC portal](https://portal.nysc.org.ng/nysc/)

Read next: [NYSC senate list and call-up letter: how to check](/blog/nysc-senate-list-call-up-letter-how-to-check)`,
  },
  {
    slug: "ptdf-research-grant-2026-how-to-apply",
    title: "PTDF Research Grant 2026: Who Can Apply and How to Submit",
    excerpt: "PTDF is inviting research proposals for its 2026 Annual Oil and Gas Research Grant Competition. Deadline is Wednesday, 10 February 2027. Principal Researcher should be a senior academic resident in Nigeria.",
    date: "20 December 2026",
    published_date: "2026-12-20T20:55:00Z",
    author: "Shamsuddeen Yusuf",
    category: "recruitment",
    category_display: "Recruitment Guides",
    meta_description: "PTDF Research Grant 2026: eligibility, eight themes, 5,000 word proposal format, budget caps and how to apply before 10 February 2027.",
    content: `The Petroleum Technology Development Fund (PTDF) is inviting qualified researchers to submit proposals for the Annual Oil and Gas Research Grant Competition (2026 Cycle). This is a research grant, not a staff job advert. Proposals must be submitted electronically through the official PTDF research grant portal. The deadline on the official guidelines page is Wednesday, 10 February 2027.

PTDF has not published a fixed grant amount in the official call. Successful proposals will receive research grants released in instalments based on milestones. Maximum project duration is 24 months.

### Who can apply

- Nigerian citizens resident in Nigeria
- Working in academic institutions, companies, research organisations or NGOs
- The Principal Researcher should be a senior academic
- Collaboration with industry is strongly encouraged
- Collaboration with Nigerians abroad is welcome, but the Principal Researcher must reside in Nigeria
- Multidisciplinary teams are advantageous

### The eight research themes

1. Energy Security, Basin Development and Subsurface Excellence
2. Sustainable Production, Enhanced Oil Recovery and Asset Integrity
3. Gas Commercialisation, Utilisation and Flare Reduction
4. Integrated Technologies, Renewables and Low-Carbon Solutions
5. Environmental Sustainability, Circular Economy and ESG
6. Digital Oilfield, Automation and Emerging Technologies
7. Facilities Engineering, Infrastructure, Local Content and Industrial Systems
8. Energy Economics and Finance; Fiscal Systems; Policy Analytics and Human Capital Development

Choose one theme that fits your project. Your cover page must state the research mission (theme) and project title.

### Proposal format

Your proposal must not exceed 5,000 words. PTDF expects these sections:

1. Cover page: research mission (theme) and project title
2. Executive summary, one page
3. Background and problem definition
4. Literature review and gap analysis
5. Objectives
6. Methodology
7. Research plan and timeline, with a Gantt chart
8. Commercialisation and adoption plan
9. Research budget and justification
10. Capacity building components
11. References
12. Tables and figures, in line with the portal sectional format
13. Appendices

Formatting: 1.5 spacing, Times New Roman size 12, 2.54 cm margins on all sides, APA 7 citation and reference style. No personal or institutional identifiers, including names and logos, are allowed in submissions.

### Budget caps to check

PTDF gives nominal caps to aid self-assessment before submitting:

- Equipment: 25%
- Personnel: 20%
- Travel and collaboration: 5%
- Dissemination: 3%
- Institutional charges: 10%

### How selection works

A team of academic and industry resource persons will shortlist proposals for oral presentation. Shortlisted Principal Researchers will defend their proposals before a panel. Assessment covers industry relevance, novelty, objectives, methodology, research plan, commercialisation plan, budget and value for money, and team and institutional capacity.

### How to apply

1. Read the full official guidelines linked at the end of this page.
2. Confirm your Principal Researcher and team meet the eligibility rules.
3. Choose your research theme.
4. Create an account on the official PTDF research grant portal.
5. Prepare your proposal in the required format, with no names or logos inside the submission.
6. Submit electronically through the portal before Wednesday, 10 February 2027.
7. Keep your submission confirmation safe.

Do not pay anybody to submit for you. PTDF enquiries in the official call go to the PTDF email addresses listed there.

### Frequently asked questions

**Is this a job recruitment?**
No. It is a research grant competition for research teams.

**Must the Principal Researcher be a senior academic?**
PTDF says the Principal Researcher should be a senior academic, and must reside in Nigeria.

**Can Nigerians abroad join the team?**
Yes, collaboration with Nigerians abroad is welcome, but the Principal Researcher must reside in Nigeria.

**How much is the grant?**
The official call does not publish a fixed amount. Grants are released in instalments based on milestones, for projects up to 24 months.

**When is the deadline?**
Wednesday, 10 February 2027, on the official guidelines page.

### Official sources

- PTDF research grant portal: https://oilandgasresearch.ptdf.gov.ng
- Official guidelines: https://oilandgasresearch.ptdf.gov.ng/guidelines

Last checked: 20 December 2026.`,
  },

  {
    slug: "cdcfib-final-list-appointment-letter-training-date",
    title: "CDCFIB Final List: Is It Out? Appointment Letter and Training Date",
    excerpt: "No. Checked 20 December 2026, CDCFIB has not released the final list on its official portal. No appointment letter collection date and no training date announced.",
    date: "20 December 2026",
    published_date: "2026-12-20T11:30:00Z",
    author: "Shamsuddeen Yusuf",
    category: "recruitment",
    category_display: "Recruitment Guides",
    meta_description: "CDCFIB final list, appointment letter and training date checked 20 Dec 2026: not out yet, no date announced. How to check your dashboard safely.",
    content: `No. As checked 20 December 2026, CDCFIB has not released the final list on its official portal. No appointment letter collection date and no training date have been announced there. Do not pay anybody for appointment or training placement.

### What the official portal says

The official portal, recruitment.cdcfib.gov.ng, says the 2024/2025 Recruitment Exercise has reached its final stage. It says the final outcome for candidates who successfully complete and pass the NDLEA substance abuse screening will be communicated through the official recruitment portal after the screening exercise.

### How to check

1. Go to recruitment.cdcfib.gov.ng yourself.
2. Log in with your NIN and registered phone number, or Screening ID, if the portal asks.
3. Check your application status on your dashboard.
4. Wait for the final outcome on the portal after NDLEA screening.
5. Do not travel for appointment letter or training from a forwarded message.

### Frequently asked questions

**Is there a PDF final list?**
No official PDF was found. Check your dashboard on the official portal.

**Does the drug test mean I have the job?**
No. The final outcome is still to come.

**When is training?**
No official training date has been announced yet.

**When is appointment letter collection?**
No collection date has been announced yet.

### Related pages

- [CDCFIB status and official portal](/agencies/cdcfib)
- [Immigration Service status](/agencies/nis)
- [Correctional Service status](/agencies/ncos)
- [EFCC shortlist and aptitude test date](/blog/efcc-recruitment-shortlist-status-2026)
- [FRSC camp invitation: no email yet?](/blog/frsc-recruitment-shortlist-training-status-2026)

### Official source

- CDCFIB recruitment portal: https://recruitment.cdcfib.gov.ng

Last checked: 20 December 2026.`,
  },

  {
    slug: "nysc-portal-registration-mobilisation-guide",
    title: "NYSC portal and registration: step by step guide",
    excerpt: "No NYSC batch registration is open right now, checked 20 December 2026. Here is the official portal, who can register, and every step before camp.",
    date: "20 December 2026",
    published_date: "2026-12-20T01:45:00Z",
    author: "Shamsuddeen Yusuf",
    category: "recruitment",
    category_display: "Recruitment Guides",
    meta_description: "NYSC portal guide: official registration portal, mobilisation steps, senate list, requirements, call-up letter, part-time and foreign-trained graduates. Checked 20 Dec 2026.",
    content: `No NYSC batch registration is open right now. We checked the official NYSC portal on 20 December 2026 and it says no batch is open at the moment. Do not pay anybody for a secret registration link.

This guide is for prospective corps members. It is not an NYSC staff job advert.

### The official portals

- **nysc.gov.ng** for official news and mobilisation timetable
- **portal.nysc.org.ng** for registration, dashboard and call-up letter

Use only these addresses. Check the spelling before you enter your password.

### Who can register

- Nigerian graduates mobilised through their institution
- Foreign-trained Nigerian graduates who meet NYSC requirements
- Part-time graduates, who register to print their Exclusion Letter from the dashboard

For locally trained graduates, only names on the Senate or Academic Board approved result list submitted by the institution can register.

### Before registration opens

1. Confirm your name is on your school senate list.
2. Check your name, date of birth, course and matriculation number are correct.
3. Prepare a functional email address you can open.
4. Prepare a Nigerian phone number.
5. Prepare a clear passport photograph on white or off-white background, face fully shown.
6. Keep your JAMB number ready if you studied full-time in Nigeria.

### How to register when a batch opens

1. Open the official portal linked at the end of this page.
2. Select the active batch.
3. Create your account with your functional email.
4. Activate the account from the email link.
5. Fill your personal and institution details carefully.
6. Upload a clean passport photograph.
7. Declare your true health status.
8. Married female graduates who want concessional posting should upload marriage documents during registration.
9. Submit and keep your call-up number safe.
10. Print your call-up letter online if you chose that option, or collect it from your school.

Never register by proxy. NYSC warns that fake documents can lead to demobilisation, decamping and prosecution.

### Foreign-trained graduates

Bring originals and photocopies. Downloaded certificates, statements of result and attestation letters are not accepted. You need your degree or HND certificate, full transcript, O level certificate with at least five credits including English and Mathematics, and your Nigerian international passport showing your study travel. Physical verification is done in camp, so do not send your credentials home before verification.

### After registration

Your dashboard self-services include correction of name, date of birth, course and class of degree, relocation application after camp, and printing call-up, exclusion and relocation letters. Corrections are time limited, so check every detail before you submit.

### Warning

RecruitmentAlert is not NYSC. Nobody can sell you mobilisation, posting or relocation. If a page asks for payment outside the official portal process, stop and verify on nysc.gov.ng first.

### Official links

- [https://nysc.gov.ng](https://nysc.gov.ng)
- [https://portal.nysc.org.ng/nysc/](https://portal.nysc.org.ng/nysc/)

See our [NYSC portal hub](/agencies/nysc) for current status and all guides.`,
  },
  {
    slug: "nysc-senate-list-call-up-letter-how-to-check",
    title: "NYSC senate list and call-up letter: how to check",
    excerpt: "Your name must be on the senate list before you can register. Here is how to verify your details and get your call-up number and letter.",
    date: "20 December 2026",
    published_date: "2026-12-20T01:46:00Z",
    author: "Shamsuddeen Yusuf",
    category: "recruitment",
    category_display: "Recruitment Guides",
    meta_description: "Check NYSC senate list, verify your details, understand call-up number and call-up letter, online printing or school collection, step by step.",
    content: `Your school comes first. NYSC can only register locally trained graduates whose names appear on the Senate or Academic Board approved result list submitted by their institution.

### Step 1: verify your senate list details

1. Use the senate list verification route on the official NYSC portal.
2. Enter your institution details as requested.
3. Confirm your full name spelling.
4. Confirm your date of birth.
5. Confirm your course of study.
6. Confirm your matriculation number.

If anything is wrong, go to your institution Student Affairs office early. NYSC corrections after registration are limited, and exemption corrections must be done within three months of online registration.

### Step 2: wait for your batch

Registration opens by batch on the official portal. Checked 20 December 2026, no batch is open. A social media post is not a batch announcement. Confirm on nysc.gov.ng or portal.nysc.org.ng.

### Step 3: register and get call-up number

1. Create and activate your portal account with a functional email.
2. Complete registration with correct details.
3. Submit successfully to generate your call-up number.
4. Keep the number private and safe.

### Step 4: get your call-up letter

You have two routes:

- **Online:** if you subscribed for online call-up processing, print from your dashboard.
- **School:** if you did not subscribe, collect your call-up number and letter from your school.

Online printing is optional. It is not a condition for national service. Confirm the exact amount on the official portal before paying anything, because old NYSC pages show different historical figures.

### If your name is not on the list

1. Do not create multiple accounts.
2. Do not pay an agent.
3. Visit your institution Student Affairs office with your result documents.
4. Ask whether your approved result was submitted to NYSC.
5. Wait for the next mobilisation window after correction.

### Warning

Fake call-up letters and fake posting promises are common. Your real state of deployment is what NYSC shows through the official process. Never pay for a preferred state.

### Official links

- [https://portal.nysc.org.ng/nysc/](https://portal.nysc.org.ng/nysc/)
- [https://www.nysc.gov.ng/faq.html](https://www.nysc.gov.ng/faq.html)

See our [NYSC portal hub](/agencies/nysc).`,
  },
  {
    slug: "nysc-exemption-exclusion-certificate-who-qualifies",
    title: "NYSC exemption and exclusion: who qualifies",
    excerpt: "Over 30 at graduation, part-time graduate, or another exempt category? Here is the difference between exemption certificate and exclusion letter.",
    date: "20 December 2026",
    published_date: "2026-12-20T01:47:00Z",
    author: "Shamsuddeen Yusuf",
    category: "recruitment",
    category_display: "Recruitment Guides",
    meta_description: "NYSC exemption certificate for over 30 at graduation and other categories, exclusion letter for part-time graduates, where to collect each document.",
    content: `Exemption and exclusion are not the same document. Using the wrong name can delay your job application.

### Certificate of Exemption: who qualifies

NYSC states a person shall not be called to serve if, at the date of graduation or obtaining the diploma or professional qualification:

- the person is over 30 years old
- the person served in the Armed Forces or Nigeria Police Force for more than nine months
- the person is staff of the Nigerian Security Organisation, State Security Service, National Intelligence Agency or Defence Intelligence Service
- the person has been conferred with a National Honour

Age is judged at graduation, not at the day you apply for a job.

### How home-trained graduates collect exemption

1. Your institution submits the master list and senate approved result to NYSC.
2. NYSC classifies who serves and who is exempted.
3. Exemption certificates are sent back to the institution.
4. Collect yours from your institution of graduation, not from an NYSC office.
5. Collect early. Corrections are only allowed within three months of online registration.

### Foreign-trained graduates

Your credentials and international passport are evaluated first. Exempted foreign graduates collect at NYSC Directorate Headquarters, Abuja, at the time communicated, with identification and physical presence.

### Exclusion Letter: part-time graduates

Part-time graduates register online when the portal opens so they can print their Exclusion Letter from the dashboard. Do not wait for camp. You are not going to camp for exclusion.

### If you were wrongly exempted

1. Collect the original exemption certificate from your institution.
2. Apply through your Student Affairs Officer.
3. The institution forwards the case to NYSC Headquarters.
4. Wait for NYSC correction process. Do not forge a new date of birth.

### For job applications

Upload the exact document you hold: Certificate of National Service, Certificate of Exemption, or Exclusion Letter. Employers are expected to demand the applicable certificate before employment.

### Official links

- [https://www.nysc.gov.ng/certcollectexp.html](https://www.nysc.gov.ng/certcollectexp.html)
- [https://portal.nysc.org.ng/nysc/](https://portal.nysc.org.ng/nysc/)

See our [NYSC portal hub](/agencies/nysc).`,
  },
  {
    slug: "nysc-relocation-redeployment-marital-health-grounds",
    title: "NYSC relocation: marital and health grounds, step by step",
    excerpt: "Relocation is not for sale. NYSC allows concessional posting and relocation on marital or serious health grounds with real documents.",
    date: "20 December 2026",
    published_date: "2026-12-20T01:48:00Z",
    author: "Shamsuddeen Yusuf",
    category: "recruitment",
    category_display: "Recruitment Guides",
    meta_description: "NYSC relocation and redeployment on marital or health grounds: documents needed, concessional posting during registration, camp and after-camp timing.",
    content: `NYSC relocation is an official process, not a paid favour. The recognised grounds in NYSC guidance are marital and serious health grounds, with evidence.

### Concessional posting during registration

Apply during online registration if you qualify. Do not wait until camp if you already have your documents.

**Marital ground** is for married female prospective corps members who want posting to their husband state of domicile. Upload:

- marriage certificate
- evidence of change of name
- evidence of husband place of domicile
- husband means of identification, such as national ID or driving licence

**Health ground** is for serious health challenges. Declare your true health status and upload:

- medical report from a federal or state general hospital
- doctor details

### Relocation in camp

Corps members can apply for relocation on marital or health grounds while in orientation camp. The process is electronic. Keep originals of every uploaded document with you.

For relocation to a husband state after deployment, NYSC guidance lists marriage certificate, newspaper publication for change of name, letter from husband employer, and husband identification.

### Relocation after camp

1. Log in to your dashboard.
2. Use the relocation self-service.
3. Upload clear evidence for your ground.
4. Your State Coordinator recommends online where required.
5. Print your relocation letter from the dashboard if approved.
6. Report as directed in the new state. Do not travel on a screenshot promise.

NYSC mobilisation guidance says after-camp relocations are carried out three months after orientation, and all relocations stop six months into the service year. Plan early and confirm current instructions on your dashboard.

### What will not work

- Paying an agent for a preferred state
- Fake marriage certificate or fake medical report
- Registering by proxy
- Leaving camp without written permission

Fake documents can lead to demobilisation, decamping and prosecution.

### Official links

- [https://www.nysc.gov.ng/faq.html](https://www.nysc.gov.ng/faq.html)
- [https://portal.nysc.org.ng/nysc/](https://portal.nysc.org.ng/nysc/)

See our [NYSC portal hub](/agencies/nysc).`,
  },
  {
    slug: "nysc-orientation-camp-ppa-certificate-guide",
    title: "NYSC camp, PPA, CDS and certificate: the service year",
    excerpt: "Three weeks orientation, primary assignment, community development service, then passing out. Here is the full NYSC service year in order.",
    date: "20 December 2026",
    published_date: "2026-12-20T01:49:00Z",
    author: "Shamsuddeen Yusuf",
    category: "recruitment",
    category_display: "Recruitment Guides",
    meta_description: "NYSC service year explained: 3 weeks orientation camp, place of primary assignment, CDS, final clearance and Certificate of National Service collection.",
    content: `The NYSC service year has four main parts. You must take part satisfactorily in each part before you qualify for the Certificate of National Service.

### 1. Orientation course: 3 weeks

Service starts with a compulsory three-week orientation course in camp. It includes physical training, drills, lectures on the host state, professional lectures and skill acquisition training.

Before camp:

1. Print your call-up letter or collect it from your school.
2. Carry your original credentials.
3. Medical and other licensed professionals should carry their licences.
4. Foreign-trained graduates must bring all original documents uploaded online, plus translated versions where needed, and complete physical verification in camp.
5. Do not leave camp without written consent of the State Coordinator.

Pregnant and nursing mothers should note NYSC guidance that orientation camp is not ideal for them and they will not be accommodated.

### 2. Place of Primary Assignment, PPA

After orientation, NYSC posts you to your Place of Primary Assignment. Posting considers your specialisation, with emphasis on rural areas and agriculture, health, education and infrastructure.

Report on time, accept your posting through official channels, and keep your employer clearance records clean. Refusing posting or reporting late can bring discipline and extension of service.

### 3. Community Development Service, CDS

CDS is where corps members identify host community needs and work with the community on projects. Keep your CDS attendance and clearance. Your final certificate process needs clearance from your employer and CDS inspector.

### 4. Winding up and passing out

At the end of the service year, usually the 12th month, corps members present final clearance letters from employers to Zonal or Local Government Inspectors for assessment and debriefing.

### Certificate of National Service

Certificates go to State Secretariats for delivery to deserving corps members. You present employer clearance, CDS clearance and your ID card. Certificate is not issued by proxy. NYSC does not reprint lost or burnt certificates; a letter of confirmation is issued instead. If your certificate has an error traceable to NYSC, return it immediately to the State Certification Officer.

### Allowance truth

Do not plan around social media figures. Confirm your allowance, bank details and clearance status through your dashboard, employer, Local Government Inspector and State Secretariat. State or employer top-ups are separate from federal allowance and can change.

### Official links

- [https://www.nysc.gov.ng/serviceyear.html](https://www.nysc.gov.ng/serviceyear.html)
- [https://www.nysc.gov.ng/certcollectcns.html](https://www.nysc.gov.ng/certcollectcns.html)

See our [NYSC portal hub](/agencies/nysc).`,
  },

  {
    slug: "adsphcda-shortlist-interview-dates-2026",
    title: "ADSPHCDA shortlist is out: interviews 21 to 23 December 2026",
    excerpt: "The Adamawa State Primary Health Care Development Agency has released its interview shortlist. Interviews run Monday 21 to Wednesday 23 December 2026 by LGA at the agency headquarters in Jimeta, Yola.",
    date: "20 December 2026",
    published_date: "2026-12-19T23:31:00Z",
    author: "Shamsuddeen Yusuf",
    category: "recruitment",
    category_display: "Recruitment Guides",
    meta_description: "ADSPHCDA shortlist 2026 is out. Interview dates 21, 22 and 23 December 2026 by LGA, venue in Jimeta Yola, how to check your Application ID and print your invitation slip.",
    content: `The interview shortlist is out. This is confirmed on the official ADSPHCDA recruitment portal, checked 20 December 2026.

Applications have closed. They opened on 14 December 2026 and closed on 18 December 2026. There is no new application window.

### Interview dates

Interviews run for three days, by your LGA of origin:

- **Day 1:** Monday, 21 December 2026
- **Day 2:** Tuesday, 22 December 2026
- **Day 3:** Wednesday, 23 December 2026

Come only on your own LGA's day. Your invitation slip shows your day and time.

### Venue

ADSPHCDA Headquarters, Kofare Layout, Jimeta, Yola.

### How to check if you are shortlisted

1. Open the official portal linked at the end of this page.
2. Choose your LGA of origin and open its list. The lists show Application IDs only, so find your own Application ID.
3. You can also log in and check your status on the portal.
4. If you are shortlisted, print your interview invitation slip. It shows your day and time.

### What to bring

- Your printed interview invitation slip
- Your NIN slip
- The **originals** of all documents you uploaded during application

### Warning

Recruitment is free. No one is authorised to collect money on behalf of the Agency. Do not pay anybody for shortlisting, interview or appointment.

### Official portal

- [https://recruitment.adsphcda.org.ng](https://recruitment.adsphcda.org.ng)

See the original advert on our [ADSPHCDA Recruitment 2026 job page](/jobs/adsphcda-recruitment-2026-0043-ga).`,
  },

  {
    slug: "jamb-profile-code-epin-cbt-centres-2027",
    title: "JAMB profile code, e-PIN and CBT centres 2027",
    excerpt: "Generate JAMB profile code free, buy correct e-PIN by 15 January 2027, and complete registration only at an accredited CBT centre by 17 January.",
    date: "19 December 2026", published_date: "2026-12-19T11:58:00Z", author: "Shamsuddeen Yusuf", category: "recruitment", category_display: "Education Guides",
    meta_description: "JAMB profile code free route, SMS cost, e-PIN fees and deadlines, pre-registration and accredited CBT centre steps for 2027 UTME.",
    content: `Start with your profile code, then buy the correct e-PIN, then finish at an accredited CBT centre. RecruitmentAlert is not JAMB.

### Profile code
1. Generate it free on jamb.gov.ng or the JAMB pre-registration app.
2. Or send NIN, a space, then your 11-digit NIN to 55019 or 66019. JAMB says SMS costs ₦100.
3. Keep the phone number and email you used. You will need them again for result and CAPS.

### e-PIN and fees
- e-PIN sales close 15 January 2027.
- UTME without mock: ₦7,200.
- UTME with mock: ₦8,700.
- Decide about mock before paying. Mock selection closes 20 December 2026.

### CBT centre
1. Start pre-registration at prereg.jamb.gov.ng if you want.
2. Go to an accredited CBT centre for biometric capture and final registration by 17 January 2027.
3. Check name, subjects, institution, course and phone number before submit.
4. Keep registration slip safe and take a clear photo of it.

### Warning
Use only jamb.gov.ng addresses. Do not pay an agent for profile code, special centre or score upgrade.

### Official links
- [https://jamb.gov.ng](https://jamb.gov.ng)
- [https://prereg.jamb.gov.ng](https://prereg.jamb.gov.ng)`,
  },
  {
    slug: "jamb-subject-combination-guide-2027",
    title: "JAMB subject combination 2027: choose before you register",
    excerpt: "English is compulsory. Choose three other UTME subjects that match your course and institution requirements before CBT registration closes 17 January 2027.",
    date: "19 December 2026", published_date: "2026-12-19T11:59:00Z", author: "Shamsuddeen Yusuf", category: "recruitment", category_display: "Education Guides",
    meta_description: "How to choose JAMB subject combination 2027 for science, arts, social science and commercial courses. Check course requirements before registration.",
    content: `Wrong subjects can block admission even with a high score. Choose carefully before you submit.

### Simple rule
- Use of English is compulsory for every candidate.
- Add three subjects required for your course.
- Check both JAMB requirements and your chosen institution requirements. They can differ.

### Common patterns
- Medicine, Nursing, Pharmacy and many health courses: English, Biology, Chemistry, Physics.
- Engineering and physical sciences: English, Mathematics, Physics, Chemistry.
- Computer Science: English, Mathematics, Physics, plus Chemistry or another accepted science subject depending on institution.
- Law and many arts courses: English, Literature in English, plus two relevant arts or social science subjects.
- Accounting, Banking and Finance, Business Administration: English, Mathematics, Economics, plus Commerce, Accounting or another accepted subject depending on institution.
- Mass Communication and social sciences: English plus three relevant subjects accepted by the institution.

These are patterns, not a promise for every school. Confirm your exact course on the official JAMB brochure or institution page before registration.

### Before CBT centre
1. Write your first and second institution choices.
2. Write course and four subjects.
3. Check O-Level subjects too. UTME subjects alone are not enough.
4. At the centre, read the screen yourself before submit.

### Warning
Do not copy a friend subject combination if your course is different. Change after registration may not save a wrong choice.`,
  },
  {
    slug: "jamb-result-direct-entry-mock-2027",
    title: "JAMB result, Direct Entry and mock 2027: what to watch",
    excerpt: "Mock selection closes 20 December 2026, mock is 20 February 2027, UTME is 15 to 25 March, and Direct Entry documents run 18 January to 10 March 2027.",
    date: "19 December 2026", published_date: "2026-12-19T12:00:00Z", author: "Shamsuddeen Yusuf", category: "recruitment", category_display: "Education Guides",
    meta_description: "JAMB mock 2027 date, UTME dates, how result checking normally works, Direct Entry document dates and CAPS next steps.",
    content: `Keep these dates. Come back here when result or admission starts.

### Dates
- Mock selection closes: 20 December 2026.
- Direct Entry application documents: 18 January to 10 March 2027.
- Mock exam: 20 February 2027.
- UTME: 15 to 25 March 2027.

### Mock
Mock is practice. It does not replace UTME. If you paid with mock, watch jamb.gov.ng for your mock slip and centre instructions. Do not pay anybody for mock result or score upgrade.

### Result
When JAMB announces result release, use only official jamb.gov.ng routes and your registered details. Keep registration number, phone number and email safe. Anybody promising to increase score is lying.

### Direct Entry
Direct Entry candidates should prepare previous qualification documents and submit within 18 January to 10 March 2027 through official JAMB process. Confirm institution requirements before you choose course.

### After result
1. Check CAPS on efacility.jamb.gov.ng.
2. Watch institution post-UTME or screening notices.
3. Accept admission only on CAPS.
4. Do not pay for guaranteed admission.

### Official links
- [https://jamb.gov.ng](https://jamb.gov.ng)
- [https://efacility.jamb.gov.ng](https://efacility.jamb.gov.ng)`,
  },
  {
    slug: "jamb-2027-utme-registration-dates-fees-how-to-register",
    title: "JAMB 2027 UTME registration: dates, fees and how to register",
    excerpt: "JAMB 2027 UTME registration is open. e-PIN sales close 15 January 2027, registration closes 17 January, and mock selection closes 20 December 2026.",
    date: "19 December 2026", published_date: "2026-12-19T10:55:00Z", author: "Shamsuddeen Yusuf", category: "recruitment", category_display: "Education Guides",
    meta_description: "JAMB 2027 UTME registration dates, fees, free profile code, pre-registration and CBT steps. Mock selection closes 20 December 2026.",
    content: `JAMB 2027 UTME registration is open for the 2027/28 academic session. We checked JAMB on 19 December 2026. RecruitmentAlert is not JAMB.

### Important dates
- e-PIN sales: 3 December 2026 to 15 January 2027.
- Registration: 7 December 2026 to 17 January 2027.
- Mock selection closes: 20 December 2026.
- Mock exam: 20 February 2027.
- UTME: 15 to 25 March 2027.
- Direct Entry application documents: 18 January to 10 March 2027.

### Fees
- UTME without mock: ₦7,200.
- UTME with mock: ₦8,700.
- NCE/ND Agricultural Non-Technological programmes: ₦4,200.

### How to register
1. Generate your profile code free on jamb.gov.ng or the JAMB pre-registration app. You can also send NIN, a space, then your 11-digit NIN to 55019 or 66019. JAMB says the SMS route costs ₦100.
2. Buy the correct e-PIN. Decide about the mock before you pay.
3. Start pre-registration at prereg.jamb.gov.ng if you want to reduce time at the CBT centre.
4. Go to an accredited CBT centre to complete registration and biometric capture.
5. Check every detail before you submit and keep your registration slip safe.

### Who can apply
Candidates should generally be 16 years old by 30 September 2027. JAMB says underage candidates may apply, but they must meet the exceptional-candidate conditions, including at least 80 percent in each required assessment.

### Warning
Use only websites ending in jamb.gov.ng. Do not pay anybody for admission, score upgrade or a special registration link.

### Official links
- [https://jamb.gov.ng/News](https://jamb.gov.ng/News)
- [https://prereg.jamb.gov.ng](https://prereg.jamb.gov.ng)`,
  },
  {
    slug: "jamb-caps-admission-status-2026-how-to-check-accept",
    title: "JAMB CAPS admission status 2026: how to check and accept",
    excerpt: "Check your 2026 JAMB admission status on e-Facility and CAPS. Polytechnic, monotechnic and college of education admissions run to 31 December 2026.",
    date: "19 December 2026", published_date: "2026-12-19T10:56:00Z", author: "Shamsuddeen Yusuf", category: "recruitment", category_display: "Education Guides",
    meta_description: "How to check JAMB CAPS admission status 2026, accept an offer, understand not admitted and admission in progress. Official e-Facility steps.",
    content: `If you wrote JAMB in 2026, check CAPS yourself. RecruitmentAlert is not JAMB, and checking admission status is free.

We checked the official route on 19 December 2026. Public university admissions were directed to conclude by 31 October 2026 and private universities by 30 November. Polytechnics, monotechnics and colleges of education run to 31 December 2026.

### How to check
1. Go to efacility.jamb.gov.ng and log in with your JAMB email and password.
2. Select Check Admission Status.
3. Choose 2026 and enter your registration number if asked.
4. Select Access My CAPS.
5. Open Admission Status.

If CAPS shows only a welcome page on your phone, turn on Desktop site in your browser and log in again.

### What the status means
- Congratulations or offered admission: you have an offer. Accept or reject it on CAPS.
- Admission in progress: your institution has recommended you and JAMB is processing it.
- Not admitted: no offer is showing now. It can change while admissions for your institution type are still open.
- Transfer approval: check the new course or institution carefully before you approve.

### Warning
Do not pay anybody for CAPS upgrade, admission status code or guaranteed admission. Use only websites ending in jamb.gov.ng.

### Official links
- [https://efacility.jamb.gov.ng](https://efacility.jamb.gov.ng)
- [https://jamb.gov.ng/Caps](https://jamb.gov.ng/Caps)`,
  },
  {
    slug: "jamb-change-of-course-institution-2026-how-to-do-it",
    title: "JAMB change of course and institution 2026: how to do it",
    excerpt: "JAMB change of course or institution is done through e-Facility. Confirm the total on your invoice before payment and check your institution deadline.",
    date: "19 December 2026", published_date: "2026-12-19T10:57:00Z", author: "Shamsuddeen Yusuf", category: "recruitment", category_display: "Education Guides",
    meta_description: "JAMB change of course and institution 2026 steps, fee warning, deadlines and official e-Facility route checked 19 December 2026.",
    content: `You can request a JAMB change of course or institution through your e-Facility account. RecruitmentAlert is not JAMB.

We checked this guide on 19 December 2026. Timing matters: public university admissions were directed to conclude by 31 October 2026, private universities by 30 November, while polytechnics, monotechnics and colleges of education run to 31 December 2026. A change does not guarantee admission.

### Before you pay
1. Confirm the new institution is still admitting for your programme.
2. Check the subject combination and O-Level requirements.
3. Confirm the total shown on your e-Facility invoice before payment. Guides commonly report ₦2,500 plus a service charge, so do not rely on a forwarded price.
4. Make sure the course and institution are correct. A wrong choice can waste your admission chance.

### How to do it
1. Log in at efacility.jamb.gov.ng.
2. Open the change of course or institution service.
3. Select the new institution and course carefully.
4. Pay only through the payment options shown on the official portal.
5. Submit, save your receipt and keep checking CAPS.

### Warning
Do not send your JAMB password to an agent. Do not pay anybody who promises guaranteed admission after a change.

### Official link
- [https://efacility.jamb.gov.ng](https://efacility.jamb.gov.ng)`,
  },

  {
    slug: "kaduna-subeb-recruitment-2026-opens-21-december",
    title: "Kaduna SUBEB recruitment 2026: opens 21 December, closes 3 January",
    excerpt: "Kaduna SUBEB recruitment is not yet open. The official portal opens Monday 21 December 2026 at 12:00 a.m. and closes Sunday 3 January 2027 at 11:59 p.m. Prepare your documents now.",
    date: "19 December 2026",
    published_date: "2026-12-19T09:12:00Z",
    author: "Shamsuddeen Yusuf",
    category: "recruitment",
    category_display: "Recruitment Guides",
    meta_description: "Kaduna SUBEB recruitment 2026 opens 21 December 2026 and closes 3 January 2027. Assistant Education Officer, Education Officer II and Education Officer I requirements. Official portal.",
    content: `Kaduna SUBEB recruitment is coming, but it is not yet open.

We checked the official portal on 20 December 2026. Do not apply on any other website before the opening date.

### Dates to remember

- Opens: Monday 21 December 2026 at 12:00 a.m.
- Closes: Sunday 3 January 2027 at 11:59 p.m.
- Application window: 14 days.

We are not publishing a vacancy number. The official information we checked did not give us a confirmed number of vacancies, so do not trust a number shared on social media.

### Positions and requirements

**Assistant Education Officer, GL07**

- Minimum of a National Certificate in Education (NCE) from an accredited and reputable institution.
- Must be 40 years of age or below.
- Must be computer literate.
- Teachers' Registration Council of Nigeria (TRCN) certificate will be an advantage.
- NYSC was not listed for this position in the information we checked.

**Education Officer II, GL08**

- Minimum of a degree in Education (B.Ed.) from an accredited and reputable institution.
- NYSC discharge certificate.
- Must be 40 years of age or below.
- Must be computer literate.
- Teachers' Registration Council of Nigeria (TRCN) certificate will be an advantage.

**Education Officer I, GL09**

- Minimum of a Master's Degree in Education (M.Ed.) from an accredited and reputable institution.
- NYSC discharge certificate.
- Must be 40 years of age or below.
- Must be computer literate.
- Teachers' Registration Council of Nigeria (TRCN) certificate will be an advantage.

### Prepare your documents now

Keep these ready before the portal opens:

1. Your NCE, B.Ed. or M.Ed. certificate, based on the position you want.
2. Your NYSC certificate if you are applying for GL08 or GL09.
3. Your TRCN certificate if you have it. It will be an advantage for GL07, GL08 and GL09.
4. Evidence of computer literacy if you have it.
5. A valid means of identification.
6. Your correct phone number and email address.

This is a preparation list. Follow the exact document instructions on the official portal when it opens.

### Warning

Application is free. Do not pay anybody for a slot, form, shortlist or posting. Anybody asking for money is not helping you.

Wait for Monday 21 December 2026, then apply only through the official portal below.

### Official portal

- [https://portal.subeb.kdsg.gov.ng](https://portal.subeb.kdsg.gov.ng)`,
  },
  {
    slug: "nigerian-army-92rri-final-list-training-date-status-2026",
    title: "Nigerian Army 92RRI final list and training date: status checked 19 December 2026",
    excerpt: "92RRI screening held from 17 November to 1 December 2026. We found no official final list or training date on 19 December 2026, so do not travel on a forwarded notice.",
    date: "19 December 2026",
    published_date: "2026-12-19T09:13:00Z",
    author: "Shamsuddeen Yusuf",
    category: "recruitment",
    category_display: "Recruitment Guides",
    meta_description: "Nigerian Army 92RRI final list and training date status checked 19 December 2026. Screening was 17 November to 1 December 2026. No official final list or training date found.",
    content: `Many 92RRI candidates are asking for the final list and training date. Here is the truth we checked on 19 December 2026.

### Status today

- Screening held from 17 November to 1 December 2026.
- The official recruitment portal is recruit.army.mil.ng.
- We found no official final list on 19 December 2026.
- We found no official training date on 19 December 2026.

That means a final list or training date shared on WhatsApp, Facebook or a blog is not confirmed until the Nigerian Army publishes it officially.

### What to do now

1. Keep your screening documents and identification together.
2. Keep the phone number and email you used active.
3. Check only the official portal below for the final list and training instructions.
4. Do not travel for training based on a forwarded notice.
5. Sign up for a free Army alert on RecruitmentAlert.

### Warning

Nigerian Army recruitment is free. Do not pay anybody for final list, training slot or posting.

### Official portal

- [https://recruit.army.mil.ng](https://recruit.army.mil.ng)`,
  },
  {
    slug: "nigeria-customs-recruitment-second-batch-status-2026",
    title: "Nigeria Customs recruitment second batch: status checked 19 December 2026",
    excerpt: "The ASC II final list came out in July 2026 and screening held on 31 August 2026 in Gwagwalada. We found no second batch list, date or new advert on 19 December 2026.",
    date: "19 December 2026",
    published_date: "2026-12-19T09:14:00Z",
    author: "Shamsuddeen Yusuf",
    category: "recruitment",
    category_display: "Recruitment Guides",
    meta_description: "Nigeria Customs recruitment second batch status checked 19 December 2026. ASC II final list was in July 2026. No second batch list, date or new advert found on customs.gov.ng.",
    content: `Many applicants are asking about Nigeria Customs recruitment second batch. Here is the truth we checked on 19 December 2026.

### Status today

- The ASC II final list came out in July 2026.
- Screening held on 31 August 2026 in Gwagwalada.
- We checked customs.gov.ng on 19 December 2026.
- We found no second batch list.
- We found no second batch date.
- We found no new recruitment advert.

That means any second batch list or date shared on WhatsApp, Facebook or a blog is not confirmed until Nigeria Customs Service publishes it officially.

### What to do now

1. Keep your application documents and identification together.
2. Keep the phone number and email you used active.
3. Check only the official website below for a new advert or list.
4. Do not pay anybody for second batch, screening or appointment.
5. Sign up for a free Customs alert on RecruitmentAlert.

### Warning

Nigeria Customs recruitment is free. Anybody asking for money for a slot or appointment letter is not helping you.

### Official website

- [https://customs.gov.ng](https://customs.gov.ng)`,
  },
  {
    slug: "frsc-recruitment-shortlist-training-status-2026",
    title: "FRSC Camp Invitation: No Email Yet? Shortlist and Training Status",
    excerpt: "FRSC portal is closed. Some candidates were invited to training in September 2026, but that is not appointment. Checked 20 December 2026, here is what to do if you got no email.",
    date: "20 December 2026",
    published_date: "2026-12-19T09:15:00Z",
    author: "Shamsuddeen Yusuf",
    category: "recruitment",
    category_display: "Recruitment Guides",
    meta_description: "FRSC camp invitation email checked 20 Dec 2026: some candidates invited to training Sept 2026, no appointment yet, no public final list PDF. No email, what to do.",
    content: `FRSC portal is closed and existing applicants will be contacted for further steps. Some candidates who passed screening and interviews were already invited to training schools and FRSC Academy in September 2026. That invitation is not an appointment letter. No public final list PDF was found. Checked 20 December 2026.

### Important correction

Our earlier page said no official training date was found. That is true for a public date, but incomplete: training invitations already happened for some candidates in September 2026, according to an FRSC statement reported on 17 to 18 September 2026. No appointment letter had been issued at that time. Invitation is not appointment.

The official portal today, recruitment.frsc.gov.ng, says applications are closed and existing applicants will be contacted for further steps. It publishes no public final list, camp date or appointment notice.

### No email yet, what to do

1. Search your inbox, spam and promotions for FRSC.
2. Log in to recruitment.frsc.gov.ng and check your status if login is available.
3. Keep the phone and email you applied with active.
4. Do not travel from another person's invitation screenshot.
5. Do not pay for a camp slot or appointment letter.
6. Wait for contact through official FRSC channels. General contacts: toll free 122, info@frsc.gov.ng.

### Frequently asked questions

**Is the FRSC shortlist PDF out?**
No public PDF was found on the official portal.

**Does camp invitation mean appointment?**
No. Training, screening and regimentation must still be completed.

**I got no email. Am I out?**
Not confirmed. No email can mean not in a batch yet, or the email was missed. Check spam and the portal, then wait for official contact.

### Related pages

- [FRSC status and official portal](/agencies/frsc)
- [CDCFIB final list and appointment letter](/blog/cdcfib-final-list-appointment-letter-training-date)
- [EFCC shortlist and aptitude test date](/blog/efcc-recruitment-shortlist-status-2026)

### Official source

- FRSC recruitment portal: https://recruitment.frsc.gov.ng

Last checked: 20 December 2026.`,
  },

  {
    slug: "inec-ad-hoc-staff-training-shortlist-status-2026",
    title: "INEC ad-hoc staff training and shortlist: status checked 19 December 2026",
    excerpt: "INECPRES registration is closed. Registered applicants can log in for their acknowledgement slip. We found no official INEC training timetable on 19 December 2026, so do not travel on a WhatsApp date.",
    date: "19 December 2026",
    published_date: "2026-12-19T09:05:00Z",
    author: "Shamsuddeen Yusuf",
    category: "recruitment",
    category_display: "Recruitment Guides",
    meta_description: "INEC ad-hoc staff shortlist and training status checked 19 December 2026. Registration closed on INECPRES. No official training timetable found. How to check safely.",
    content: `Many applicants are searching for INEC ad-hoc staff shortlist and training dates. Here is the truth we checked on 19 December 2026.

### Status today

- The official INECPRES portal says registration is closed.
- New applications are no longer being accepted.
- Already registered applicants can log in to view their application or download their acknowledgement slip.
- We found no official INEC training timetable or shortlist notice on the official INEC website on 19 December 2026.

Some blogs are sharing proposed training dates. Proposed is not confirmed. Do not travel, and do not pay anybody, based on a date from WhatsApp or a blog.

### What to do now

1. Log in only at pres.inecnigeria.org, typed by yourself.
2. Download and keep your acknowledgement slip.
3. Keep the phone number and email you registered with active.
4. Wait for INEC to publish training or shortlist information on inecnigeria.org or INECPRES.
5. Sign up for a free INEC alert on RecruitmentAlert.

### Warning

INEC ad-hoc recruitment is free. Anybody asking for money for shortlist, training slot or posting is not helping you.`,
  },
  {
    slug: "efcc-recruitment-shortlist-status-2026",
    title: "EFCC Shortlist and Aptitude Test Date: Is the December 3 Notice Real?",
    excerpt: "No. EFCC disowned the December 3 aptitude test notice on 29 November 2026. Checked 20 December 2026, no shortlist or test date is announced.",
    date: "20 December 2026",
    published_date: "2026-12-19T09:06:00Z",
    author: "Shamsuddeen Yusuf",
    category: "recruitment",
    category_display: "Recruitment Guides",
    meta_description: "EFCC shortlist and aptitude test date checked 20 Dec 2026: December 3 notice is fake, EFCC disowned it 29 Nov. No shortlist announced. Official portal truth.",
    content: `No. EFCC disowned the December 3 aptitude test notice on 29 November 2026. Checked 20 December 2026, the official portal still says applications are reviewed and shortlisted candidates will be notified by email and on the portal. No shortlist or test date is announced.

### What EFCC officially said

EFCC published a press statement titled "No Update on EFCC's Recruitment Exercise" on 29 November 2026. It said the Commission had not made any statement, update or directive to applicants, and told the public to disregard online information about a purported aptitude test schedule. EFCC also said it does not charge any fee or make any demand on applicants.

### What to do now

1. Check the email you registered with, including spam.
2. Check only recruitment.efcc.gov.ng.
3. Keep your printed application and original documents ready for screening if shortlisted.
4. Pay nobody. EFCC does not authorise agents to collect money.

### Frequently asked questions

**Is the EFCC shortlist out?**
No official shortlist has been announced yet.

**How will I know if I am shortlisted?**
By the email you registered with and on the official portal.

**Is the December 3 test real?**
No. EFCC disowned it on 29 November 2026.

### Related pages

- [EFCC status and official portal](/agencies/efcc)
- [CDCFIB final list and appointment letter](/blog/cdcfib-final-list-appointment-letter-training-date)
- [FRSC camp invitation: no email yet?](/blog/frsc-recruitment-shortlist-training-status-2026)

### Official sources

- EFCC press statement: https://efcc.gov.ng/news/press-statement-no-update-on-efccs-recruitment-exercise
- EFCC recruitment portal: https://recruitment.efcc.gov.ng

Last checked: 20 December 2026.`,
  },
  {
    slug: "police-constables-training-date-status-2026",
    title: "Police constables training date: no official date yet, checked 19 December 2026",
    excerpt: "50,000 police constables were selected in the last exercise, but we found no official training start date on PSC news on 19 December 2026. Do not report on a fake notice.",
    date: "19 December 2026",
    published_date: "2026-12-19T09:07:00Z",
    author: "Shamsuddeen Yusuf",
    category: "recruitment",
    category_display: "Recruitment Guides",
    meta_description: "Nigeria Police constables training date status checked 19 December 2026. No official PSC training date found. Official portal and fake notice warning.",
    content: `Successful police constable candidates are asking one question: when will training start?

Here is what we checked on 19 December 2026.

### Status today

- The Police Service Commission recruited 50,000 constables in the last exercise.
- The application portal was npfapplication.psc.gov.ng.
- Applications closed on 8 February 2026 after extension.
- We checked PSC official news on 19 December 2026 and found no official training start date notice.

That means any training reporting date you see on WhatsApp, Facebook or a blog is not confirmed until PSC or Nigeria Police Force publishes it officially.

### What to do now

1. Keep your call-up or success documents, NIN slip and certificates together.
2. Keep the phone number and email you applied with active.
3. Check only psc.gov.ng and npf.gov.ng for training notice.
4. Do not travel to any police college on a forwarded notice.
5. Sign up for a free Police alert on RecruitmentAlert.

### Warning

Police recruitment is free. Do not pay for training slot, posting or call-up letter.`,
  },

  {
    slug: "nnpc-akk-training-2027-not-verified-yet",
    title: "NNPC AKK Training 2027: what we know, what is not verified yet",
    excerpt: "A flyer claims NNPC AKK training for HND and degree holders closes 15 January 2027. We checked NNPC and NCDMB official websites on 19 December 2026 and found no notice. Do not pay, and do not send your NIN or bank details.",
    date: "19 December 2026",
    published_date: "2026-12-19T08:45:00Z",
    author: "Shamsuddeen Yusuf",
    category: "recruitment",
    category_display: "Recruitment Guides",
    meta_description: "NNPC AKK Training 2027 is not verified yet. No official NNPC or NCDMB notice was found on 19 December 2026. Do not pay or send NIN, bank details or BVN to the flyer email.",
    content: `A flyer is spreading on WhatsApp and Facebook about NNPC AKK training for HND and degree holders in 2027.

Before you send your documents anywhere, read this first. As at 19 December 2026, this training is **not verified yet**. There is no official notice for this intake on the NNPC or NCDMB website.

### What the flyer claims

- Human Capacity Development training under the Ajaokuta-Kaduna-Kano (AKK) Gas Pipeline Project
- Sponsors named: NNPC through NGIC, with BrentexCPP and NCDMB
- HND or degree in Engineering or Physical Sciences
- Age 23 to 35
- A NOGIC JQS profile is required
- Evidence should be sent to applications@akktraining[.]ng
- Claimed deadline: 15 January 2027, with training from February 2027

### What we checked on 19 December 2026

- The AKK pipeline is real. NNPC announced first gas to Abuja on 14 December 2026.
- NGIC, BrentexCPP, NCDMB and NOGIC JQS are all real.
- We found no notice for this training intake on nnpcgroup.com, the official NNPC website.
- We found no notice for this training intake on ncdmb.gov.ng, the official NCDMB website.
- News sites sharing the flyer, including Legit.ng and Nigeria Startup Act, say independent confirmation from the sponsors is still outstanding.

Real names on a flyer do not make the flyer real. Anybody can copy real names onto a design.

### What to do now

1. Do not pay anybody for a slot. Real government and NNPC programmes do not sell slots.
2. Do not send your NIN, bank details or BVN to applications@akktraining[.]ng, or to any email on the flyer.
3. Wait for NNPC, NCDMB, NGIC or BrentexCPP to confirm the training on an official website or verified channel.
4. Sign up for a free NNPC alert on RecruitmentAlert, so you hear it first if the training becomes real.

### Our promise

If official confirmation comes, with a real publication date and closing date, RecruitmentAlert will publish the full requirements and the official application link here.

Until then, treat this flyer as unverified, and warn anybody who sends it to you.`,
  },
  {
    slug: "nin-name-mismatch-how-to-correct-it",
    title: "NIN name mismatch: how to correct it before you apply",
    excerpt: "If the name on your NIN record is different from your certificates, fix it early through NIMC. Here are the official documents, the official fee, and the safe way to do it.",
    date: "17 December 2026",
    published_date: "2026-12-17T19:11:00Z",
    author: "Shamsuddeen Yusuf",
    category: "recruitment",
    category_display: "Recruitment Guides",
    meta_description: "Correct a NIN name mismatch through the official NIMC self-service portal. Documents required, the N2,000 official fee, and how to avoid fake modification sites.",
    content: `Your certificate says one name. Your NIN record says another spelling, or the names are in a different order.

This is a common problem, and it is better to fix it before a recruitment portal opens. At screening, officers compare your documents. A name that does not match can raise questions and delay you, even when the documents are truly yours.

The good news: you correct your NIN record yourself through NIMC. You do not need an agent.

### First, check what is wrong

Put these side by side and compare them letter by letter:

- Your NIN slip or NIN record
- Your academic certificates
- Your birth certificate or declaration of age
- Your NYSC certificate, if you have one

Note the exact difference. Is it one letter? A missing middle name? Names in a different order? Knowing the exact problem helps you prepare the right documents.

Also decide which spelling is correct. The corrected NIN name should match the name on your main certificates, because those are the documents screening officers will hold in their hands.

### The official way to correct it

The National Identity Management Commission (NIMC) runs an online Self-Service Modifications portal. NIMC says the portal handles change of name, phone number, date of birth and address requests.

The official address is selfservicemodification.nimc.gov.ng. Type it yourself. Do not follow a modification link a stranger sent you on WhatsApp or social media.

### Documents NIMC asks for a name change

NIMC lists these documents for change of name modification:

- Court affidavit
- Newspaper extract (the newspaper publication announcing the change)
- Marriage certificate, where the change is because of marriage
- Another government ID

Prepare clear scans or clear photos of each document before you start. The names on the affidavit, the newspaper extract and your other ID should agree with the corrected name you will type on the portal.

### What it costs

NIMC publishes its fees openly. Modification costs N2,000 per updatable field. Date of birth is separate and carries its own fee of N28,574.

So if anybody asks you for a large amount to "correct your NIN name", be careful. Compare what they ask with the official fee first.

### Steps on the portal

1. Go to selfservicemodification.nimc.gov.ng and verify your NIN to log in.
2. On your dashboard, select the name modification option.
3. Complete the payment on the portal.
4. Type the corrected name exactly as it appears on your certificates.
5. Upload your supporting documents.
6. Preview the change and read it slowly. This is the version that will go on your record.
7. Tick the attestation box and submit your request.
8. Save your modification transaction slip from the modification table.

After approval, NIMC sends a notification, and your updated NIN slip is sent to your email. You can also print the slip from your dashboard.

### If your date of birth is also wrong

Date of birth correction is stricter than a name correction. NIMC requires:

- A digitised National Population Commission (NPC) Birth Certificate for those born after 1992, or
- A digitised NPC Attestation Certificate for those born before 1992

The fee is N28,574. Because age limits matter in recruitment, check your date of birth against your birth certificate early, not in the closing week of an advert.

### Mistakes to avoid

- Paying an agent to use a lookalike website. Fake portals steal money and identity documents.
- Uploading an affidavit whose name spelling differs from what you typed on the portal.
- Correcting your NIN to a new spelling that still does not match your certificates.
- Waiting until you are shortlisted. Correction takes time, and screening dates do not wait.
- Editing a certificate or NIN slip yourself. That is forgery, and it can end your application and more.

### After the correction

1. Download or print your updated NIN slip.
2. Compare it again with your certificates, letter by letter.
3. Keep the transaction slip and your supporting documents in your document folder.
4. Then apply with confidence. See our checklist of [documents to prepare before any government recruitment](/blog/documents-to-prepare-before-government-recruitment).

When you are ready, check the [latest verified jobs](/jobs) and the [agency directory](/agencies) for official portal addresses.

### Questions people ask

**Can I apply while my correction is still processing?**
Read the advert first. If the advert asks for a NIN that matches your documents, a pending correction is a risk at screening. Start the correction early so you are not deciding under pressure.

**My name changed after marriage. What extra document do I need?**
NIMC asks for your marriage certificate in that case, together with the court affidavit, newspaper extract and another government ID.

**Somebody offered to correct it for me for a big fee. Should I pay?**
Check the official fee first: N2,000 per updatable field on NIMC's published fee list. The portal is self-service, so you can do it yourself on the official address.

### Sources

- National Identity Management Commission (NIMC), Self-Service Modifications: https://nimc.gov.ng/self-service-modifications/
- National Identity Management Commission (NIMC), Fees: https://nimc.gov.ng/fees/

Last verified: 17 December 2026.`
  },
  {
    slug: "documents-to-prepare-before-government-recruitment",
    title: "Documents to prepare before any government recruitment",
    excerpt: "Many people miss a government job before the test because one document is missing, expired, or carrying a different name. Gather these early and follow the official advert first.",
    date: "10 December 2026",
    published_date: "2026-12-10T20:30:00Z",
    author: "Shamsuddeen Yusuf",
    category: "recruitment",
    category_display: "Recruitment Guides",
    meta_description: "Prepare your NIN, academic certificates, NYSC certificate and origin certificate before a government recruitment portal opens. A plain checklist for Nigerian applicants.",
    content: `Many people miss a government job before the test. Sometimes one document is missing, expired, or carrying a different name.

Portals often open for a short time. If your documents are ready before the advert comes out, you apply calmly and without rushing.

This checklist covers the documents Nigerian government adverts ask for again and again. Gather your documents now, and always follow the official advert first.

### 1. National Identification Number (NIN)

- Your NIN is an 11-digit number issued by the National Identity Management Commission (NIMC).
- NIMC says enrolment is free and the number is yours for life.
- Check that the name and date of birth on your NIN record match your certificates. A mismatch can stop your application at screening.

### 2. Academic certificates

Prepare clear copies of every certificate the advert asks for. Common ones:

- First School Leaving Certificate
- WAEC, NECO, NABTEB or GCE O'Level certificate
- ND, NCE, HND or degree certificate, as the role requires
- Professional licence or membership certificate, if the role asks for it

If you only have a statement of result, check whether the advert accepts it. Some adverts accept it; some ask for the certificate itself.

### 3. NYSC certificate

For graduate roles, adverts commonly ask for one of these:

- NYSC Certificate of National Service (discharge certificate), or
- Certificate of Exemption, or
- Letter of Exclusion

NYSC states that a person who is over 30 at graduation is exempted from service and issued a Certificate of Exemption. Keep whichever document applies to you ready, do not wait until a portal asks for it.

### 4. Birth certificate or declaration of age

- This proves your age against the age limit in the advert.
- The date must agree with your NIN record and your school records.

### 5. State or local government of origin certificate

- Many federal recruitments ask for this, and federal character distribution uses your state of origin.
- Get it from your local government of origin, not where you currently live, unless the advert says otherwise.

### 6. Passport photograph

- Recent, clear, plain background, white background is the common requirement.
- Keep a soft copy on your phone in the size and format portals usually accept, and printed copies for screening.

### 7. Your CV and referees

- Keep an updated CV ready. Our guide on [writing your CV for Nigerian government jobs](/blog/how-to-write-your-cv-for-nigerian-government-jobs) shows the official format many institutions ask for.
- Note the names, addresses, phone numbers and emails of your referees. Some adverts ask referees to send confidential reports directly.

### Arrange your documents well

1. Scan every document clearly. Blurry uploads can delay or spoil an application.
2. Name each file clearly, for example: surname-nin, surname-degree, surname-nysc.
3. Keep originals in one folder for physical screening, and photocopies separate.
4. Check every name spelling across all documents. If they differ, fix it through the issuing body before you apply, do not edit a certificate yourself.

### Mistakes to avoid

- Applying with a different name order from the NIN record.
- Uploading a result printout where the advert asked for a certificate.
- Waiting until the closing week to look for the origin certificate.
- Paying an agent to "arrange" documents. Government recruitment is free, read [why government jobs never ask for payment](/blog/why-legitimate-nigerian-government-jobs-never-ask-for-payment).

### Questions people ask

**Can I apply without NYSC?**
It depends on the role and the advert. Some roles do not require it. Graduate roles commonly require discharge, exemption or exclusion. Read the advert.

**My certificate name is different from my NIN. What should I do?**
Correct the record with the body that issued it before applying. Screening officers compare documents.

**Where do I see current open jobs?**
Check our [latest jobs](/jobs) and the [agency directory](/agencies) for official portal addresses.

### Sources

- National Identity Management Commission (NIMC), "The National Identification Number (NIN)": https://nimc.gov.ng/nin/
- National Youth Service Corps (NYSC), certificate of exemption requirements: https://www.nysc.gov.ng/certcollectexp.html
- Official adverts linked from each job on RecruitmentAlert.

Last checked: 15 December 2026.`
  },
  {
    slug: "how-to-write-your-cv-for-nigerian-government-jobs",
    title: "How to write your CV for Nigerian government jobs",
    excerpt: "A government CV is not a private-company CV. Follow the exact format given, fine design will not help if a required section is missing.",
    date: "10 December 2026",
    published_date: "2026-12-10T20:20:00Z",
    author: "Shamsuddeen Yusuf",
    category: "recruitment",
    category_display: "Recruitment Guides",
    meta_description: "A government CV is not a private-company CV. Follow the exact official format Nigerian institutions ask for, personal details, education, experience and referees.",
    content: `A government CV is not a private-company CV.

Many Nigerian government institutions, universities, teaching hospitals and agencies, ask for your CV in a fixed format. Follow the exact format given. Fine design will not help if a required section is missing.

This guide uses the Federal University of Health Sciences, Otukpo (FUHSO) advert as an example, because it lists every section clearly. Other institutions ask for almost the same sections with small differences.

### Before you start

- Use one clear font and simple headings. No colours, no tables that break when printed.
- Write your surname first, in capital letters, as many official formats require.
- Every date and qualification in the CV must match your certificates.

### Sections in the official format

**1. Full name**
Surname first, in capitals, then your other names. Example shape: YUSUF Shamsuddeen.

**2. Place and date of birth**
Write both. Your date of birth must match your birth certificate and NIN record.

**3. Nationality and state of origin**
State your nationality, your state of origin, and your local government area (LGA).

**4. Addresses and contact**
- Permanent home address
- Present postal address
- Phone number (GSM) that you actually answer
- Email address you check often

**5. Marital status and children**
Where the format asks, state your marital status and the number and ages of your children. Only include what the advert asks for.

**6. Institutions attended, with dates**
List each school, the years you attended, and the qualification you obtained. Most recent first.

**7. Qualifications obtained**
List each qualification with the year. Include professional qualifications and licences if they apply to the role.

**8. Work experience**
List where you worked, your role, and the dates. Most recent first. Keep each entry short and true.

**9. Publications**
For academic roles, list your publications. If you have none and the role is not academic, follow what the advert asks.

**10. Honours and distinctions**
Awards or honours, with the year, if you have them.

**11. Extra-curricular activities**
Brief and relevant. This section is small; do not pad it.

**12. Position applied for**
Write the exact post title from the advert. If the advert has post codes, include the code.

**13. Referees**
Names and addresses of three referees (as in the FUHSO example). Tell your referees before you submit, some institutions ask them to send confidential reports directly to the Registrar.

**14. NYSC certificate**
State your NYSC discharge, exemption or exclusion status clearly.

**15. Any other relevant information**
Only information that helps this application. Keep it short.

### Five rules that protect your application

1. **Truth only.** Screening compares your CV against original certificates. One invented date can end the process.
2. **Match your documents.** Names, dates and qualification titles must agree across CV, certificates and NIN.
3. **Follow the advert's copy count.** For example, FUHSO asked for five hard copies of the application, certificates and CV in a sealed envelope, that is one example only. Another institution may ask for a different number, so follow the advert you are applying to.
4. **Print cleanly.** Check every page before sealing or uploading.
5. **Keep a copy.** Save the final CV file and one printed copy for screening day.

### What to prepare with the CV

Your CV travels with your certificates. Our checklist of [documents to prepare before any government recruitment](/blog/documents-to-prepare-before-government-recruitment) covers the full set.

### Questions people ask

**Should I add a photo to a government CV?**
Only if the advert asks for one. Many ask for a separate passport photograph instead.

**Can I use my private-sector CV?**
Only if it contains every section the advert requires, in a clear order. When in doubt, rebuild it in the official format.

**How long should it be?**
As long as the required sections need, complete and clear beats short and missing information.

### Sources

- Federal University of Health Sciences, Otukpo (FUHSO) recruitment advert (example official CV format), see our [FUHSO job page](/jobs/fuhso-otukpo-recruitment-2026-0037-ga) for the official link.
- Official adverts linked from each job on RecruitmentAlert.

Last checked: 15 December 2026.`
  },
  {
    slug: "what-happens-after-you-apply-government-recruitment",
    title: "What happens after you apply: shortlist, CBT and screening",
    excerpt: "You have submitted your form. Then you hear nothing. Silence is normal, here is what happens next, from shortlisting to screening and appointment.",
    date: "10 December 2026",
    published_date: "2026-12-10T20:10:00Z",
    author: "Shamsuddeen Yusuf",
    category: "recruitment",
    category_display: "Recruitment Guides",
    meta_description: "Shortlisting, CBT, physical screening, interview and appointment explained simply so Nigerian applicants know what to expect after applying.",
    content: `You have submitted your form. Then you hear nothing.

Do not panic, silence is normal. Each stage removes some candidates, and weeks can pass between stages. Knowing what comes next helps you prepare and helps you spot scammers who promise to jump the line.

Every agency runs its own process, so the order can differ. Always follow the official advert and the agency portal first.

### Stage 1: Application screening

The agency checks applications against the advert:

- Age limit for the role
- Required qualification
- Required documents uploaded clearly
- One application per person, where the advert says so

Applications that fail these checks are dropped here, even if the form submitted.

### Stage 2: Shortlisting

Candidates who pass screening are shortlisted for the next stage.

**Shortlisted does not mean you have the job.** It only means you can move to the next stage.

How agencies announce shortlists varies:

- A list or status check on the official portal
- Email or SMS from the agency
- A notice on the agency website

Check the portal yourself; do not depend on SMS. Our [agency directory](/agencies) lists official portal addresses.

### Stage 3: Computer-Based Test (CBT) or written test

Many recruitments include a test. It commonly covers:

- English and verbal reasoning
- Mathematics and numerical reasoning
- General knowledge and current affairs
- Knowledge related to the role

Practise timed questions, and check your venue, date and what to bring on the official notice only.

### Stage 4: Physical screening and document check

Here officers compare you and your originals against your application:

- Original certificates and photocopies
- NIN and identity documents
- Birth certificate or declaration of age
- State or local government of origin certificate
- NYSC discharge, exemption or exclusion document, if the role requires it
- Passport photographs and your invitation or acknowledgement slip

A name or date that does not match can end your process at this stage. Our [documents checklist](/blog/documents-to-prepare-before-government-recruitment) helps you get ready early.

Some uniformed services also check physical and medical fitness at this stage, as their adverts state.

### Stage 5: Interview

Candidates who pass screening may face a panel. Expect questions about:

- Your qualification and experience
- The work of the agency
- Why you want the role

Answer plainly and truthfully. Panels compare answers with your documents.

### Stage 6: Final list and appointment

Successful candidates are notified through official channels and issued appointment letters. Documentation and posting follow the agency's process.

Until you hold an official appointment letter from the agency, nobody can honestly promise you the job.

### How to protect yourself while you wait

- **Do not pay anybody** for shortlisting, CBT questions, screening or appointment. Read [why government jobs never ask for payment](/blog/why-legitimate-nigerian-government-jobs-never-ask-for-payment).
- Check only the official portal and agency website for lists. Fake shortlists circulate on social media.
- Keep the phone number and email on your application active.
- Keep your documents folder ready; screening notices can give short notice.

### Questions people ask

**How long does the whole process take?**
It varies by agency and exercise. Weeks to months is common. Anybody promising a fixed fast date for money is a warning sign.

**I was not shortlisted. Can I appeal?**
Only through a channel the agency itself publishes. Do not pay anybody who claims they can add your name.

**Where do I check open jobs while I wait?**
See our [latest jobs](/jobs), each one links to the employer's own page with the real closing date.

### Sources

- Federal Civil Service Commission (FCSC) official notices: https://www.fedcivilservice.gov.ng/post-press
- Official adverts and portal notices linked from each job on RecruitmentAlert.

Last checked: 15 December 2026.`
  },
  {
    slug: "how-to-build-a-telegram-bot-with-python-and-django-that-sends-automatic-notifications",
    title: "How to build a Telegram bot with Python and Django that sends automatic notifications",
    excerpt: "I will show you how to build a simple Telegram bot with Python, Django and PostgreSQL, BotFather setup, webhook handling, saving chat IDs, and posting alerts to a channel.",
    date: "29 July 2026",
    published_date: "2026-07-29T12:00:00Z",
    author: "Shamsuddeen Yusuf",
    category: "tech",
    category_display: "Tech Guides",
    meta_description: "Step-by-step guide to building a simple Telegram bot with Python, Django REST Framework and PostgreSQL, BotFather setup, webhook handler, and channel posting.",
    content: `Job alerts only help if they reach people on time. This guide shows the bot pattern behind fast alerts, so you can build the same for your own community, or follow new verified jobs on our [latest jobs page](/jobs) and set a free job alert.

This is the basic pattern we started with when setting up automated posts to our Telegram channel, @RecruitmentAlertch. It handles incoming \`/start\` and \`/help\` messages via a webhook, saves chat IDs in PostgreSQL, and posts new alerts to a channel.

*(Note: the examples below use synchronous HTTP calls with \`requests\` so the code stays easy to read. Before putting a high-traffic bot into production, verify the Telegram secret-token header on every webhook request and move outbound sends to a background queue like Celery.)*

---

### What you need

1. Python 3.10+ and Django installed in a virtual environment.
2. PostgreSQL connected to your Django project.
3. A public HTTPS URL (or Ngrok while testing locally) so Telegram can reach your webhook.

---

### Step 1: Create the bot with BotFather

Open Telegram, search for \`@BotFather\`, and send \`/newbot\`:

\`\`\`bash
/newbot
# BotFather asks for a display name:
RecruitmentAlert Bot

# BotFather asks for a username ending in "bot":
your_alert_bot

# BotFather replies with your HTTP API token:
# YOUR_BOT_TOKEN
\`\`\`

Keep the token in your \`.env\` file and never commit it to Git:

\`\`\`bash
TELEGRAM_BOT_TOKEN=YOUR_BOT_TOKEN
TELEGRAM_WEBHOOK_SECRET=YOUR_WEBHOOK_SECRET
TELEGRAM_CHANNEL_CHAT_ID=@RecruitmentAlertch
\`\`\`

---

### Step 2: Save chat IDs in PostgreSQL

Create a model in \`apps/bot/models.py\` to record users who start your bot:

\`\`\`python
# apps/bot/models.py
from django.db import models
from django.utils import timezone


class TelegramSubscriber(models.Model):
    chat_id = models.BigIntegerField(unique=True, db_index=True)
    username = models.CharField(max_length=150, blank=True, default="")
    first_name = models.CharField(max_length=150, blank=True, default="")
    is_active = models.BooleanField(default=True, db_index=True)
    subscribed_at = models.DateTimeField(default=timezone.now)

    class Meta:
        db_table = "telegram_subscribers"
        ordering = ["-subscribed_at"]

    def __str__(self):
        return f"{self.first_name} ({self.chat_id})"
\`\`\`

Run migrations:

\`\`\`bash
python manage.py makemigrations bot
python manage.py migrate bot
\`\`\`

---

### Step 3: Write the Django webhook view

Telegram sends each message as an HTTP POST JSON payload. Check the \`X-Telegram-Bot-Api-Secret-Token\` header so random callers cannot fake updates, then handle \`/start\` and \`/help\`:

\`\`\`python
# apps/bot/views.py
import hmac
import logging
import os
import requests
from django.utils.decorators import method_decorator
from django.views.decorators.csrf import csrf_exempt
from rest_framework import status
from rest_framework.response import Response
from rest_framework.views import APIView
from .models import TelegramSubscriber

logger = logging.getLogger(__name__)
BOT_TOKEN = os.getenv("TELEGRAM_BOT_TOKEN", "")
WEBHOOK_SECRET = os.getenv("TELEGRAM_WEBHOOK_SECRET", "")


@method_decorator(csrf_exempt, name="dispatch")
class TelegramWebhookView(APIView):
    def post(self, request):
        if WEBHOOK_SECRET:
            header_secret = request.headers.get("X-Telegram-Bot-Api-Secret-Token", "")
            if not hmac.compare_digest(header_secret, WEBHOOK_SECRET):
                return Response({"status": "forbidden"}, status=status.HTTP_403_FORBIDDEN)

        data = request.data
        if not data or "message" not in data:
            return Response({"status": "ignored"}, status=status.HTTP_200_OK)

        message = data["message"]
        chat_id = message.get("chat", {}).get("id")
        text = message.get("text", "").strip()
        first_name = message.get("from", {}).get("first_name", "")
        username = message.get("from", {}).get("username", "")

        if not chat_id:
            return Response({"status": "error"}, status=status.HTTP_400_BAD_REQUEST)

        if text.startswith("/start"):
            subscriber, _ = TelegramSubscriber.objects.get_or_create(
                chat_id=chat_id,
                defaults={
                    "first_name": first_name,
                    "username": username,
                    "is_active": True,
                },
            )
            if not subscriber.is_active:
                subscriber.is_active = True
                subscriber.save(update_fields=["is_active"])

            welcome = (
                f"Hello {first_name}! Welcome to RecruitmentAlert.\\n\\n"
                "New jobs are posted to @RecruitmentAlertch with the employer's own link and closing date."
            )
            self.send_message(chat_id, welcome)
        elif text.startswith("/help"):
            help_text = (
                "Available commands:\\n"
                "/start - Welcome message and channel link\\n"
                "/help - Show this message\\n\\n"
                "Follow @RecruitmentAlertch for new job posts."
            )
            self.send_message(chat_id, help_text)

        return Response({"status": "ok"}, status=status.HTTP_200_OK)

    def send_message(self, chat_id: int, text: str):
        url = f"https://api.telegram.org/bot{BOT_TOKEN}/sendMessage"
        try:
            requests.post(url, json={"chat_id": chat_id, "text": text}, timeout=5)
        except requests.RequestException as err:
            logger.error("Failed to send Telegram message to %s: %s", chat_id, err)
\`\`\`

Wire the route in \`apps/bot/urls.py\`:

\`\`\`python
# apps/bot/urls.py
from django.urls import path
from .views import TelegramWebhookView

urlpatterns = [
    path("webhook/", TelegramWebhookView.as_view(), name="telegram_webhook"),
]
\`\`\`

---

### Step 4: Register the webhook with Telegram

Point Telegram at your HTTPS URL and pass the same \`secret_token\` you set in \`.env\`:

\`\`\`bash
curl -X POST "https://api.telegram.org/botYOUR_BOT_TOKEN/setWebhook" \\
     -H "Content-Type: application/json" \\
     -d '{"url": "https://example.com/telegram/webhook/", "secret_token": "YOUR_WEBHOOK_SECRET"}'
\`\`\`

A working registration returns:

\`\`\`json
{
  "ok": true,
  "result": true,
  "description": "Webhook was set"
}
\`\`\`

---

### Step 5: Post an alert to a Telegram channel

Add your bot as an administrator on your channel, then call \`sendMessage\` with the channel handle whenever you publish a new opening:

\`\`\`python
# apps/bot/services.py
import logging
import os
import requests

logger = logging.getLogger(__name__)
BOT_TOKEN = os.getenv("TELEGRAM_BOT_TOKEN", "")
CHANNEL_CHAT_ID = os.getenv("TELEGRAM_CHANNEL_CHAT_ID", "@RecruitmentAlertch")


def post_alert_to_channel(job_title: str, agency_name: str, job_url: str) -> bool:
    text = (
        f"NEW JOB POST\\n\\n"
        f"Agency: {agency_name}\\n"
        f"Title: {job_title}\\n"
        f"Details & how to apply: {job_url}\\n\\n"
        f"Government recruitment is free. Do not pay anybody."
    )
    url = f"https://api.telegram.org/bot{BOT_TOKEN}/sendMessage"
    try:
        res = requests.post(
            url,
            json={
                "chat_id": CHANNEL_CHAT_ID,
                "text": text,
                "disable_web_page_preview": True,
            },
            timeout=5,
        )
        if res.status_code == 200:
            return True
        logger.error("Telegram returned status %s", res.status_code)
        return False
    except requests.RequestException as err:
        logger.error("Error posting to Telegram channel: %s", err)
        return False
\`\`\`

---

### Next steps before heavy use

This code is synchronous, each Telegram call runs inside the request cycle. For a busy site, queue \`post_alert_to_channel\` in Celery or a background job, handle Telegram's rate limits, and keep \`TELEGRAM_WEBHOOK_SECRET\` enabled so only Telegram can trigger your webhook.

*(RecruitmentAlert started on Python and Django and now runs on TypeScript, TanStack Start, and Turso/libSQL, using the same simple channel-posting approach.)*

Last checked: 15 December 2026.`
  },
  {
    slug: "how-to-spot-a-fake-nnpc-recruitment",
    title: "How to spot a fake NNPC recruitment",
    excerpt: "Scammers like NNPC's name because many Nigerians want to work there. Seven plain checks before you click any NNPC job link or enter your details.",
    date: "24 July 2026",
    published_date: "2026-07-24T10:00:00Z",
    author: "Shamsuddeen Yusuf",
    category: "recruitment",
    category_display: "Recruitment Guides",
    meta_description: "Scammers like NNPC's name because many Nigerians want to work there. Seven plain checks to spot fake NNPC portals and WhatsApp broadcasts.",
    content: `Scammers like NNPC's name because many Nigerians want to work there. Fake portals and WhatsApp broadcasts pop up every few weeks, even when NNPC Limited is not hiring.

Here are seven plain checks before you click a link or enter your details.

---

### 1. Check the web address: it must be on nnpcgroup.com

NNPC Limited posts real recruitment notices on its own website, [https://www.nnpcgroup.com](https://www.nnpcgroup.com) (and its careers subdomain, \`careers.nnpcgroup.com\`).

Fake sites change the address slightly, using names like:

- \`nnpcrecruitment2026-portal.online\`
- \`nnpc-job-portal.com.ng\`
- \`nnpc-careers-apply.site\`

Look closely at the address bar in your browser. If the main domain does not end in \`nnpcgroup.com\`, close the page. You can check the official link anytime on our [NNPC agency page](/agencies/nnpc).

---

### 2. Anybody asking for money is running a scam

NNPC recruitment is free. Do not pay for a form, screening pin, test registration, medical check, or guarantor form.

No real agency asks job applicants to transfer money into a personal bank account, OPay, or PalmPay wallet. If a site or agent asks for payment, walk away.

---

### 3. Watch out for standalone Google Forms and Blogspot links

NNPC Limited runs its own careers portal on \`nnpcgroup.com\`. It does not collect graduate trainee or experienced-hire applications through random \`forms.gle\`, \`blogspot.com\`, or free blog pages shared on WhatsApp.

*(Note: a few Nigerian universities do link a Google Form directly from their own \`.edu.ng\` site. Never fill any standalone form sent in a chat unless you first confirm it on the employer's own website.)*

---

### 4. Watch out for panic messages ("closing tonight!")

Scammers rush you so you do not stop to check. They add countdown timers or write things like: *"NNPC recruitment closes at midnight! Only 500 slots left!"*

Real NNPC adverts give clear closing dates published on \`nnpcgroup.com\` and in national newspapers. Take two minutes to check the official site before acting.

---

### 5. Watch out for WhatsApp or Telegram admins promising a "slot"

Fake groups claim to be run by "NNPC HR" or "board members" offering direct placement in exchange for money. Nobody can sell you an NNPC slot.

RecruitmentAlert has one Telegram channel: \`@RecruitmentAlertch\`. We will never message you first to ask for money.

---

### 6. Check the logo and spelling

Fake portals are often put together in a hurry. Watch out for sloppy English, broken pages, or the old NNPC Corporation emblem instead of NNPC Limited's current branding.

---

### 7. Never enter your BVN or ATM card details

No job form needs your BVN, ATM card number, expiry date, or CVV. Any recruitment site asking for banking details is trying to steal from your account.

---

### Quick check before you apply or forward a link

1. **Check the address:** Is it \`nnpcgroup.com\`? Compare it with our [NNPC page](/agencies/nnpc).
2. **Check for fees:** Is anybody asking for money? If yes, leave immediately.
3. **Warn others:** If you spot a fake NNPC site, [report it on our contact page](/contact).

### Sources

- NNPC Limited official website: https://www.nnpcgroup.com
- RecruitmentAlert NNPC status page: /agencies/nnpc

Last checked: 15 December 2026.`
  },
  {
    slug: "official-gov-ng-recruitment-portals-the-verified-list-for-2026",
    title: "Official Nigerian government recruitment portals for 2026",
    excerpt: "Scammers copy government websites and change the address small-small. Twelve official portals checked for 2026, including non-.gov.ng exceptions like recruitment.cdcfib.gov.ng and nnpcgroup.com.",
    date: "26 July 2026",
    published_date: "2026-07-26T10:00:00Z",
    author: "Shamsuddeen Yusuf",
    category: "recruitment",
    category_display: "Recruitment Guides",
    meta_description: "Scammers copy government websites and change the address small-small. Twelve official Nigerian agency portals checked for 2026.",
    content: `> Update, checked 19 December 2026: recruitment status changes fast. Any older list saying an agency is not recruiting is superseded where that employer has since opened applications, for example Nnamdi Azikiwe University, Awka (UNIZIK) with 381 roles closing 29 January 2027, and World Food Programme (WFP) Nigeria roles with the next closing date 27 December 2026 and others closing 31 December 2026. Always confirm the current status and closing date on the official portal of the employer before you apply.

Scammers copy government websites and change the address small-small, adding extra hyphens or swapping \`.gov.ng\` for \`.online\`, \`.site\`, or \`.com.ng\`.

This page lists 12 official portals checked for 2026. Most Nigerian federal agencies use \`.gov.ng\`, while a few use their own official domains (like \`recruitment.cdcfib.gov.ng\` and \`nnpcgroup.com\`). Both are marked clearly below.

**Important:** HTTPS (the padlock icon in your browser) alone proves nothing. Fake sites use HTTPS too. Always read the actual domain name in the address bar.

---

### Security, Police & Paramilitary

1. **Nigeria Police Force (NPF) / Police Service Commission (PSC)**
   - Official portals: [https://npfrecruitment.gov.ng](https://npfrecruitment.gov.ng) and [https://recruitment.psc.gov.ng](https://recruitment.psc.gov.ng)
   - Note: Constable and specialist recruitment notices are posted jointly by the NPF and PSC. Applying is free.

2. **Economic and Financial Crimes Commission (EFCC)**
   - Official website: [https://www.efcc.gov.ng](https://www.efcc.gov.ng)
   - Note: Detective cadre adverts and disclaimers are posted on the main \`efcc.gov.ng\` domain.

3. **Nigeria Customs Service (NCS)**
   - Official website: [https://customs.gov.ng](https://customs.gov.ng)
   - Note: Always check \`customs.gov.ng\` directly before trusting any WhatsApp link.

4. **CDCFIB (NIS, NSCDC, NCoS & Federal Fire Service)**
   - Official portal: [https://recruitment.cdcfib.gov.ng](https://recruitment.cdcfib.gov.ng)
   - Note: Non-\`.gov.ng\` exception: this is the joint board portal for Immigration, Civil Defence, Correctional Service, and Federal Fire Service.

5. **National Drug Law Enforcement Agency (NDLEA)**
   - Official website: [https://www.ndlea.gov.ng](https://www.ndlea.gov.ng)
   - Careers page: [https://www.ndlea.gov.ng/careers](https://www.ndlea.gov.ng/careers)
   - Note: Real NDLEA recruitment appears on the careers page above. The late-2026 NDLEA drug test was for CDCFIB candidates, not NDLEA recruitment.

---

### Civil Service & Education

6. **Federal Civil Service Commission (FCSC)**
   - Official website: [https://www.fedcivilservice.gov.ng](https://www.fedcivilservice.gov.ng)
   - Recruitment portal (when open): [https://recruitment.fedcivilservice.gov.ng](https://recruitment.fedcivilservice.gov.ng)
   - Note: FCSC handles recruitment into core federal ministries. Check press notices on \`fedcivilservice.gov.ng\` first, fake FCSC links are very common on WhatsApp.

7. **Teachers' Registration Council of Nigeria (TRCN)**
   - Official website: [https://trcn.gov.ng](https://trcn.gov.ng)
   - Note: TRCN registers and licences professional teachers. Confirm any vacancy or registration notice on trcn.gov.ng itself before applying or paying anything.

8. **Universal Basic Education Commission (UBEC)**
   - Official website: [https://ubec.gov.ng](https://ubec.gov.ng)
   - Note: UBEC coordinates funding and standards for primary and junior secondary schools. Confirm any vacancy on ubec.gov.ng itself before applying.

---

### Finance, Tax, Energy & Ports

9. **NNPC Limited**
   - Official website: [https://www.nnpcgroup.com](https://www.nnpcgroup.com)
   - Note: Non-\`.gov.ng\` exception: real NNPC jobs appear on \`nnpcgroup.com\` and \`careers.nnpcgroup.com\`.

10. **Nigeria Revenue Service (NRS, formerly FIRS)**
    - Official status: Nigeria's federal tax authority transitioned from FIRS to the Nigeria Revenue Service (NRS). Check our [NRS agency page](/agencies/nrs) and confirm current notices on \`nrs.gov.ng\` (and official transition notices from \`firs.gov.ng\`) directly before applying. Checked 15 December 2026.

11. **Central Bank of Nigeria (CBN)**
    - Official website: [https://www.cbn.gov.ng](https://www.cbn.gov.ng)
    - Note: CBN openings are rare, so fake CBN adverts are common.

12. **Nigerian Ports Authority (NPA)**
    - Official website: [https://nigerianports.gov.ng](https://nigerianports.gov.ng)
    - Note: NPA runs the seaports of Nigeria. Confirm any vacancy on nigerianports.gov.ng itself before applying.

---

### Need another agency?

The 12 portals listed above are part of our wider [Agency Directory](/agencies) of ministries, agencies, universities and employers. If you spot a broken link or a fake portal, [report it on our contact page](/contact).

### Sources

- Official agency websites listed above and the [RecruitmentAlert Agency Directory](/agencies).

Last checked: 15 December 2026.`
  },
  {
    slug: "why-legitimate-nigerian-government-jobs-never-ask-for-payment",
    title: "Why Nigerian government jobs never ask for payment",
    excerpt: "No federal agency should collect money for recruitment, not for forms, screening, medicals, training or appointment letters. If somebody asks you to pay, it is a scam.",
    date: "27 July 2026",
    published_date: "2026-07-27T10:00:00Z",
    author: "Shamsuddeen Yusuf",
    category: "recruitment",
    category_display: "Recruitment Guides",
    meta_description: "No federal agency should collect money for recruitment, not for forms, screening, medicals, training or appointment letters. If somebody asks you to pay, it is a scam.",
    content: `No federal agency should collect money for recruitment. Not for a form, not for screening, not for medicals, not for training, and not for an appointment letter.

If somebody asks you to pay, it is a scam. Walk away.

---

### 1. Public recruitment is already funded by budget

Federal ministries, departments and agencies receive public funds through the federal budget to publish adverts, run recruitment portals, hold CBT exams, and screen applicants.

Both the Federal Civil Service Commission (FCSC) and individual agencies repeatedly state in official adverts that applying is free of charge.

---

### 2. Equal access under the Federal Character Principle

Section 14(3) of the 1999 Constitution of the Federal Republic of Nigeria sets out the Federal Character Principle so appointments reflect the whole federation across all 36 states and the FCT.

Charging job seekers for forms would lock out qualified Nigerians who cannot pay. Real public recruitment stays open and free to every qualified applicant.

---

### 3. Excuses scammers use to ask for money

Scammers invent official-sounding labels to make a transfer feel normal. Common ones include:

- "Portal maintenance fee" or "CBT slot reservation"
- "Medical clearance pin" or "scratch card"
- "Guarantor verification fee"
- "Uniform, kit, or documentation fee before shortlist"

Do not transfer money to any personal bank account, OPay, PalmPay, or third-party payment link for a government job.

---

### 4. How real agencies publish openings

Real federal and state agencies announce recruitment through:

- Their own \`.gov.ng\` website (or official domain like \`recruitment.cdcfib.gov.ng\` or \`nnpcgroup.com\`).
- National newspapers and Federal Character Commission notices.
- Official social media accounts linked from their main website.

They do not send private WhatsApp messages, Gmail offers, or Telegram DMs asking for money for a job slot. If someone asks you to pay for a government job, [report the link on our contact page](/contact).

### 5. One real exception: academy admission, not a job

Admission into the Nigerian Defence Academy Regular Course is education, not employment, and it charges an official application fee: ₦7,100 for the 79 Regular Course, paid only through Remita on the official portal. See the checked details on our [NDA recruitment status page](/agencies/nda). That fee never goes to a person, agent or WhatsApp number, and it does not make any other agency's fee request real.

### Sources

- Federal Civil Service Commission (FCSC) official website & notices: https://www.fedcivilservice.gov.ng
- Constitution of the Federal Republic of Nigeria 1999, Section 14(3) (Federal Character Principle)

Last checked: 15 December 2026.`
  },
];

// Derive readTime dynamically from word count (~200 wpm) so static
// entries can never drift from their body text.
for (const post of blogPosts) {
  post.readTime = formatReadTime(post.content);
}
