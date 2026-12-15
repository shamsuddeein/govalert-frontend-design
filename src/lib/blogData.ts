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
    slug: "documents-to-prepare-before-government-recruitment",
    title: "Documents to prepare before any government recruitment",
    excerpt: "The documents Nigerian government recruitments ask for again and again \u2014 NIN, certificates, NYSC, origin certificate \u2014 and how to get them ready before a portal opens.",
    date: "10 December 2026",
    published_date: "2026-12-10T20:30:00Z",
    author: "Shamsuddeen Yusuf",
    category: "recruitment",
    category_display: "Recruitment Guides",
    meta_description: "Prepare your NIN, academic certificates, NYSC certificate and origin certificate before a government recruitment portal opens. A plain checklist for Nigerian applicants.",
    content: `Many applicants lose a government job before the test stage. Not because they are not qualified — because a document was missing, expired, or different from the name on their certificate.

Portals often open for a short time. If your documents are ready before the advert comes, you apply calmly and correctly.

This checklist covers the documents Nigerian government recruitments ask for again and again. Always follow the exact list in the official advert for the job you want — that list wins over any general guide.

### 1. National Identification Number (NIN)

- Your NIN is an 11-digit number issued by the National Identity Management Commission (NIMC).
- NIMC says enrolment is free and the number is yours for life.
- Check that the name and date of birth on your NIN record match your certificates. A mismatch can stop your application at screening.

### 2. Academic certificates

Prepare clear copies of every certificate the advert asks for. Common ones:

- First School Leaving Certificate
- WAEC, NECO, NABTEB or GCE O'Level certificate
- ND, NCE, HND or degree certificate, as the role requires
- Professional licence or membership certificate, where the role requires it

If you only have a statement of result, check whether the advert accepts it. Some adverts accept it; some ask for the certificate itself.

### 3. NYSC certificate

For graduate roles, adverts commonly ask for one of these:

- NYSC Certificate of National Service (discharge certificate), or
- Certificate of Exemption, or
- Letter of Exclusion

NYSC states that a person who is over 30 at graduation is exempted from service and issued a Certificate of Exemption. Keep whichever document applies to you ready — do not wait until a portal asks for it.

### 4. Birth certificate or declaration of age

- This proves your age against the age limit in the advert.
- The date must agree with your NIN record and your school records.

### 5. State or local government of origin certificate

- Many federal recruitments ask for this, and federal character distribution uses your state of origin.
- Get it from your local government of origin, not where you currently live, unless the advert says otherwise.

### 6. Passport photograph

- Recent, clear, plain background — white background is the common requirement.
- Keep a soft copy on your phone in the size and format portals usually accept, and printed copies for screening.

### 7. Your CV and referees

- Keep an updated CV ready. Our guide on [writing your CV for Nigerian government jobs](/blog/how-to-write-your-cv-for-nigerian-government-jobs) shows the official format many institutions ask for.
- Note the names, addresses, phone numbers and emails of your referees. Some adverts ask referees to send confidential reports directly.

### How to organise them

1. Scan every document clearly. Blurry uploads can delay or spoil an application.
2. Name each file clearly, for example: surname-nin, surname-degree, surname-nysc.
3. Keep originals in one folder for physical screening, and photocopies separate.
4. Check every name spelling across all documents. If they differ, fix it through the issuing body before you apply — do not edit a certificate yourself.

### Common mistakes

- Applying with a different name order from the NIN record.
- Uploading a result printout where the advert asked for a certificate.
- Waiting until the closing week to look for the origin certificate.
- Paying an agent to "arrange" documents. Government recruitment is free — read [why legitimate government jobs never ask for payment](/blog/why-legitimate-nigerian-government-jobs-never-ask-for-payment).

### Frequently asked questions

**Can I apply without NYSC?**
It depends on the role and the advert. Some roles do not require it. Graduate roles commonly require discharge, exemption or exclusion. Read the advert.

**My certificate name is different from my NIN. What should I do?**
Correct the record with the body that issued it before applying. Screening officers compare documents.

**Where do I see current verified openings?**
Check our [current job alerts](/jobs) and the [agency directory](/agencies) for official portal addresses.

### Sources

- National Identity Management Commission (NIMC), "The National Identification Number (NIN)": https://nimc.gov.ng/nin/
- National Youth Service Corps (NYSC), certificate of exemption requirements: https://www.nysc.gov.ng/certcollectexp.html
- Official adverts linked from each alert on RecruitmentAlert.

Last verified: 10 December 2026.`
  },
  {
    slug: "how-to-write-your-cv-for-nigerian-government-jobs",
    title: "How to write your CV for Nigerian government jobs",
    excerpt: "Government institutions often ask for a CV in an official format. Here is that format, section by section, in plain English.",
    date: "10 December 2026",
    published_date: "2026-12-10T20:20:00Z",
    author: "Shamsuddeen Yusuf",
    category: "recruitment",
    category_display: "Recruitment Guides",
    meta_description: "The official CV format Nigerian government institutions ask for \u2014 personal details, education, experience, referees \u2014 explained section by section.",
    content: `A private-sector CV and a government CV are not the same thing.

Many Nigerian government institutions — universities, teaching hospitals and agencies — ask for your CV in an official format. If the advert gives a format, follow it exactly. A beautiful design will not save a CV that is missing required sections.

This guide uses the format in the Federal University of Health Sciences, Otukpo (FUHSO) advert as the example, because it is a complete official format. Other institutions ask for the same sections with small differences.

### Before you start

- Use one clear font and simple headings. No colours, no tables that break when printed.
- Write your surname first, in capital letters, as many official formats require.
- Every date and qualification in the CV must match your certificates.

### The official format, section by section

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
List each qualification with the year. Include professional qualifications and licences where they apply to the role.

**8. Work experience**
List where you worked, your role, and the dates. Most recent first. Keep each entry short and true.

**9. Publications**
For academic roles, list your publications. If you have none and the role is not academic, this section may not apply — follow the advert.

**10. Honours and distinctions**
Awards or honours, with the year, where you have them.

**11. Extra-curricular activities**
Brief and relevant. This section is small; do not pad it.

**12. Position applied for**
Write the exact post title from the advert. If the advert has post codes, include the code.

**13. Referees**
Names and addresses of three referees, as the FUHSO format requires. Tell your referees before you submit — some institutions ask them to forward confidential reports directly to the Registrar.

**14. NYSC certificate**
State your NYSC discharge, exemption or exclusion status clearly.

**15. Any other relevant information**
Only information that helps this application. Keep it short.

### Five rules that protect your application

1. **Truth only.** Screening compares your CV against original certificates. One invented date can end the process.
2. **Match your documents.** Names, dates and qualification titles must agree across CV, certificates and NIN.
3. **Follow the advert's copy count.** FUHSO asked for five hard copies of the application, credentials and CV in a sealed envelope. Another institution may ask for a different number — obey that advert.
4. **Print cleanly.** Check every page before sealing or uploading.
5. **Keep a copy.** Save the final CV file and one printed copy for screening day.

### What to prepare with the CV

Your CV travels with your certificates. Our checklist of [documents to prepare before any government recruitment](/blog/documents-to-prepare-before-government-recruitment) covers the full set.

### Frequently asked questions

**Should I add a photo to a government CV?**
Only if the advert asks for one. Many ask for a separate passport photograph instead.

**Can I use my private-sector CV?**
Only if it contains every section the advert requires, in a clear order. When in doubt, rebuild it in the official format.

**How long should it be?**
As long as the required sections need — complete and clear beats short and missing information.

### Sources

- Federal University of Health Sciences, Otukpo (FUHSO) recruitment advert, official CV format — see our [FUHSO alert](/jobs/0037-GA) for the official source link.
- Official adverts linked from each alert on RecruitmentAlert.

Last verified: 10 December 2026.`
  },
  {
    slug: "what-happens-after-you-apply-government-recruitment",
    title: "What happens after you apply: shortlist, CBT and screening",
    excerpt: "Submitting the form is only stage one. Here is what usually happens next in Nigerian government recruitment, and how to prepare for each stage.",
    date: "10 December 2026",
    published_date: "2026-12-10T20:10:00Z",
    author: "Shamsuddeen Yusuf",
    category: "recruitment",
    category_display: "Recruitment Guides",
    meta_description: "Shortlisting, CBT, physical screening, interview and appointment explained in plain English, so Nigerian applicants know what to expect after applying.",
    content: `You have submitted your application. Then silence.

That silence is normal. Government recruitment is a multi-stage process, and each stage removes some candidates. Knowing the stages helps you prepare instead of worrying — and helps you spot scammers who promise to skip them.

Every agency runs its own process, so stages and order can differ. This is the common pattern. The official advert and the agency portal are always the final word.

### Stage 1: Application screening

The agency checks applications against the advert:

- Age limit for the role
- Required qualification
- Required documents uploaded correctly
- One application per person, where the advert says so

Applications that fail these checks are removed here, even if the form submitted successfully.

### Stage 2: Shortlisting

Candidates who pass screening are shortlisted for the next stage.

Important: **shortlisted does not mean employed.** It means you may proceed.

How you hear about it varies:

- A list or status check on the official portal
- Email or SMS from the agency
- A notice on the agency website

Do not rely on SMS alone. Check the official portal yourself. Our [agency directory](/agencies) lists official portal addresses.

### Stage 3: Computer-Based Test (CBT) or written test

Many recruitments include a test. It commonly covers:

- English and verbal reasoning
- Mathematics and numerical reasoning
- General knowledge and current affairs
- Knowledge related to the role

Prepare by practising timed questions, and confirm your venue, date and what to bring from the official notice only.

### Stage 4: Physical screening and document verification

Here officers compare you and your originals against your application:

- Original certificates and photocopies
- NIN and identity documents
- Birth certificate or declaration of age
- State or local government of origin certificate
- NYSC discharge, exemption or exclusion document, where required
- Passport photographs and your invitation or acknowledgement slip

A name or date that does not match can end your process at this stage. Our [documents checklist](/blog/documents-to-prepare-before-government-recruitment) helps you get ready early.

Some services also check physical and medical fitness at this stage, as their adverts state.

### Stage 5: Interview

Candidates who pass screening may face a panel. Expect questions about:

- Your qualification and experience
- The work of the agency
- Why you want the role

Answer plainly and truthfully. Panels compare answers with your documents.

### Stage 6: Final list and appointment

Successful candidates are published or notified through official channels and issued appointment letters. Documentation and posting follow the agency's process.

Until you hold an official appointment letter from the agency, nobody can honestly promise you the job.

### How to protect yourself while you wait

- **Never pay** for shortlisting, CBT questions, screening or appointment. Read [why legitimate government jobs never ask for payment](/blog/why-legitimate-nigerian-government-jobs-never-ask-for-payment).
- Check only the official portal and agency website for lists. Fake shortlists circulate on social media.
- Keep your phone number and email active — the ones on your application.
- Keep your documents folder ready; screening notices can give short notice.

### Frequently asked questions

**How long does the whole process take?**
It varies by agency and exercise. Weeks to months is common. Anybody promising a fixed fast date for money is a warning sign.

**I was not shortlisted. Can I appeal?**
Only through a channel the agency itself publishes. Do not pay anybody who claims they can add your name.

**Where do I check current openings while I wait?**
See our [current job alerts](/jobs) — each one links to the official source with the real closing date.

### Sources

- Federal Civil Service Commission (FCSC) official notices: https://www.fedcivilservice.gov.ng/post-press
- Official adverts and portal notices linked from each alert on RecruitmentAlert.

Last verified: 10 December 2026.`
  },
  {
    slug: "how-to-build-a-telegram-bot-with-python-and-django-that-sends-automatic-notifications",
    title: "How to build a Telegram bot with Python and Django that sends automatic notifications",
    excerpt: "Learn how to build an automated Telegram notification bot in Python and Django. Step-by-step tutorial covering BotFather configuration, webhook handlers, storing chat IDs in PostgreSQL, and broadcasting messages.",
    date: "29 July 2026",
    published_date: "2026-07-29T12:00:00Z",
    author: "Shamsuddeen Yusuf",
    category: "tech",
    category_display: "Tech Guides",
    meta_description: "A complete step-by-step developer guide on building an automated notification Telegram bot using Python, Django REST Framework, and PostgreSQL.",
    content: `Building real-time notification infrastructure is essential for modern web applications. At RecruitmentAlert, verified recruitment alerts are posted to our Telegram channel, @RecruitmentAlertch, for job seekers who follow it.

In this tutorial, you will learn step-by-step how to build a fully functional, production-ready Telegram notification bot using Python, Django REST Framework, and PostgreSQL.

---

### Prerequisites & Architecture Overview

Before we start writing code, ensure you have:
1. Python 3.10+ and Django installed in your virtual environment.
2. A PostgreSQL database connected to your Django application.
3. A public HTTPS URL (or Ngrok during local development) for receiving webhook requests from Telegram.

Our architecture consists of four main building blocks:
1. **Bot Creation:** Obtaining an API Access Token from Telegram's BotFather.
2. **Database Model:** Storing subscriber chat IDs and preference states in PostgreSQL.
3. **Webhook Handler View:** A Django REST endpoint receiving incoming Telegram webhook JSON updates.
4. **Channel Posting:** A Python utility that posts each verified alert once to the RecruitmentAlert Telegram channel via HTTP POST requests to Telegram's Bot API, so channel members see new alerts as they are published.

---

### Step 1: Registering Your Bot with BotFather

Open your Telegram desktop or mobile app and search for \`@BotFather\`. Start a conversation and send the \`/newbot\` command:

\`\`\`bash
# Telegram Chat Session with @BotFather
/newbot
# Response: Alright, a new bot. How are we going to call it? Please choose a name.
RecruitmentAlert Bot

# Response: Good. Now let's choose a username. It must end in \`bot\`.
govalerts_bot

# Response: Done! Congratulations on your new bot.
# Use this token to access the HTTP API:
# <YOUR_TELEGRAM_BOT_TOKEN>
\`\`\`

Save your token securely in your Django \`.env\` file (never commit real tokens to source control):

\`\`\`bash
TELEGRAM_BOT_TOKEN=<YOUR_TELEGRAM_BOT_TOKEN>
\`\`\`

---

### Step 2: Defining the Subscriber Model in PostgreSQL

In your Django app (e.g. \`apps/bot/models.py\`), create a database model to track users who interact with your bot.

\`\`\`python
# apps/bot/models.py
from django.db import models
from django.utils import timezone

class TelegramSubscriber(models.Model):
    chat_id = models.BigIntegerField(unique=True, db_index=True, help_text="Telegram User/Chat ID")
    username = models.CharField(max_length=150, blank=True, default='')
    first_name = models.CharField(max_length=150, blank=True, default='')
    is_active = models.BooleanField(default=True, db_index=True, help_text="Set false if user blocks the bot")
    subscribed_at = models.DateTimeField(default=timezone.now)

    class Meta:
        db_table = 'telegram_subscribers'
        ordering = ['-subscribed_at']

    def __str__(self):
        return f"{self.first_name} ({self.chat_id})"
\`\`\`

Run Django migrations to create the database table in PostgreSQL:

\`\`\`bash
python manage.py makemigrations bot
python manage.py migrate bot
\`\`\`

---

### Step 3: Writing the Webhook Handler View in Django

Telegram sends incoming messages as HTTP POST requests containing JSON updates. We will write a Django REST API view (\`APIView\`) decorated with \`@csrf_exempt\` to handle incoming \`/start\` and \`/help\` commands.

\`\`\`python
# apps/bot/views.py
import os
import logging
from django.views.decorators.csrf import csrf_exempt
from django.utils.decorators import method_decorator
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status
import requests
CHANNEL_CHAT_ID = os.getenv("TELEGRAM_CHANNEL_CHAT_ID", "@RecruitmentAlertch")

logger = logging.getLogger(__name__)
BOT_TOKEN = os.getenv("TELEGRAM_BOT_TOKEN")

@method_decorator(csrf_exempt, name='dispatch')
class TelegramWebhookView(APIView):
    def post(self, request):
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

        # Handle /start Command
        if text.startswith("/start"):
            subscriber, created = TelegramSubscriber.objects.get_or_create(
                chat_id=chat_id,
                defaults={
                    "first_name": first_name,
                    "username": username,
                    "is_active": True,
                }
            )
            if not subscriber.is_active:
                subscriber.is_active = True
                subscriber.save()

            welcome_msg = (
                f"Hello {first_name}! Welcome to RecruitmentAlert.\\n\\n"
                "New verified alerts are posted to our Telegram channel, "
                "@RecruitmentAlertch. Join the channel to see new alerts as they are published."
            )
            self.send_telegram_message(chat_id, welcome_msg)

        return Response({"status": "ok"}, status=status.HTTP_200_OK)

    def send_telegram_message(self, chat_id: int, text: str):
        url = f"https://api.telegram.org/bot{BOT_TOKEN}/sendMessage"
        payload = {
            "chat_id": chat_id,
            "text": text,
            "parse_mode": "Markdown",
            "disable_web_page_preview": False,
        }
        try:
            requests.post(url, json=payload, timeout=5)
        except Exception as e:
            logger.error(f"Failed to send Telegram message to {chat_id}: {e}")
\`\`\`

Register the view URL in your Django \`urls.py\`:

\`\`\`python
# apps/bot/urls.py
from django.urls import path
from .views import TelegramWebhookView

urlpatterns = [
    path('webhook/', TelegramWebhookView.as_view(), name='telegram_webhook'),
]
\`\`\`

---

### Step 4: Registering the Webhook URL with Telegram API

To instruct Telegram to forward incoming updates to your Django endpoint, send a HTTP GET or POST request to Telegram's \`setWebhook\` endpoint:

\`\`\`bash
# Register Webhook with Telegram
curl -X POST "https://api.telegram.org/bot7192847192:AAH9f2kLskP19823k_ExampleTokenHere/setWebhook" \\
     -H "Content-Type: application/json" \\
     -d '{"url": "https://www.recruitmentalert.com.ng/telegram/webhook/"}'
\`\`\`

Response verification:
\`\`\`json
{
  "ok": true,
  "result": true,
  "description": "Webhook was set"
}
\`\`\`

---

### Step 5: Posting Alerts to the RecruitmentAlert Channel

When a new verified recruitment opening is created in Django, post it once to the RecruitmentAlert Telegram channel. The GovAlerts bot is a helper that sends the channel post, it does not send alerts to individual subscribers, and channel members see the new alert as soon as it is published. The bot must be an admin of the channel to post there.

\`\`\`python
# apps/bot/services.py
import os
import requests
import logging
CHANNEL_CHAT_ID = os.getenv("TELEGRAM_CHANNEL_CHAT_ID", "@RecruitmentAlertch")

logger = logging.getLogger(__name__)
BOT_TOKEN = os.getenv("TELEGRAM_BOT_TOKEN")

def post_recruitment_alert_to_channel(job_title: str, agency_name: str, portal_url: str):

    message_text = (
        f"🚨 **VERIFIED RECRUITMENT ALERT**\\n\\n"
        f"**Agency:** {agency_name}\\n"
        f"**Position:** {job_title}\\n\\n"
        f"**Official Portal:** [Apply Here]({portal_url})\\n\\n"
        f"⚡ *Government recruitment is 100% free. Never pay for job forms.*"
    )

    api_url = f"https://api.telegram.org/bot{BOT_TOKEN}/sendMessage"

    payload = {
        "chat_id": CHANNEL_CHAT_ID,
        "text": message_text,
        "parse_mode": "Markdown",
        "disable_web_page_preview": True,
    }
    try:
        res = requests.post(api_url, json=payload, timeout=5)
        if res.status_code == 200:
            return {"success": True}
        logger.error(f"Failed to post alert to channel: {res.status_code}")
        return {"success": False}
    except Exception as err:
        logger.error(f"Error posting alert to channel: {err}")
        return {"success": False}
\`\`\`

---

### Conclusion

You now have a production-ready, asynchronous notification architecture with Python, Django, PostgreSQL, and Telegram — the early architectural pattern that inspired RecruitmentAlert (which now runs on TanStack Start and Turso/libSQL while keeping the same verification-first workflow).
`
  },
  {
    slug: "how-to-spot-a-fake-nnpc-recruitment",
    title: "How to spot a fake NNPC recruitment",
    excerpt: "Learn how to identify fake NNPC recruitment websites, fraudulent WhatsApp groups, and scam portal URLs before wasting your time and money.",
    date: "24 July 2026",
    published_date: "2026-07-24T10:00:00Z",
    author: "Shamsuddeen Yusuf",
    category: "recruitment",
    category_display: "Recruitment Guides",
    meta_description: "Learn how to identify fake NNPC recruitment websites, fraudulent WhatsApp groups, and scam portal URLs before wasting your time and money.",
    content: `Searching for a job in Nigeria can be challenging, but dealing with fraudsters impersonating major federal agencies makes it exhausting. The Nigerian National Petroleum Company Limited (NNPC) is one of the most targeted institutions by recruitment scammers. Every year, thousands of unsuspecting job seekers fall victim to fake NNPC recruitment portals, losing millions of Naira in fraudulent application fees and scratch card processing payments.

At RecruitmentAlert, we check official Nigerian government portals by hand before we post any alert, to protect job seekers. Below are the 7 definitive warning signs that an NNPC recruitment notification is fraudulent.

---

### 1. The Website URL Does Not End in .nnpcgroup.com
This is the single most important rule. Official NNPC recruitment notices are published strictly on their verified enterprise domain: [https://www.nnpcgroup.com](https://www.nnpcgroup.com) or dedicated subdomains like **careers.nnpcgroup.com**.

Scammers create fake websites using similar-sounding domain names like:
- \`nnpcrecruitment2026-portal.online\`
- \`nnpc-job-portal.com.ng\`
- \`nnpc-careers-apply.site\`

Always inspect the address bar in your browser. If the domain name does not end in \`.nnpcgroup.com\`, it is 100% fake. You can cross-check the official address anytime on our [NNPC agency page](/agencies/nnpc) or in the [Agency Directory](/agencies).

---

### 2. You Are Asked to Pay an "Application Fee" or "Processing Charge"
**Legitimate Nigerian federal government recruitment processes are 100% free.** 

Fake websites will ask you to pay between ₦2,000 and ₦10,000 for:
- "Form processing fees"
- "Aptitude test registration"
- "Medical clearance screening pin"
- "Guarantor verification form"

No genuine Nigerian government agency (whether NNPC, Customs, EFCC, or Immigration) requires job applicants to transfer money into a bank account or pay via OPay/PalmPay.

---

### 3. Unsolicited Forms Hosted on Free Platforms (Google Forms / Blogspot)
NNPC Limited operates enterprise digital infrastructure and will never collect application details, CVs, or National Identification Numbers (NIN) through unsolicited Google Forms, Typeform, Blogspot, or WordPress links.

If an NNPC recruitment link redirects you to a \`forms.gle\` or \`blogspot.com\` page, close it immediately. *(Note: a few smaller Nigerian universities occasionally embed a Google Form directly inside an announcement on their own verified \`.edu.ng\` website — never trust a standalone form sent via chat unless you first confirm it on the institution's official domain.)*

---

### 4. Pressure Tactics and Short Deadlines ("Closing in 24 Hours!")
Recruitment scams rely on urgency to make you act before thinking. You will often see countdown timers or messages stating:
*"NNPC Recruitment 2026 is closing today at midnight! Only 500 slots remaining!"*

Official federal recruitment drives run for multiple weeks (typically 3 to 6 weeks) to allow candidates from all 36 states and the FCT to submit their credentials. Deadlines are published formally in national newspapers and gazettes.

---

### 5. Telegram Groups or WhatsApp Admins Promising "Direct Placement"
Scammers set up Telegram channels and WhatsApp groups claiming to be run by "NNPC HR Directors" or "Board Members". They promise guaranteed employment slots in exchange for cash deposits.

RecruitmentAlert has one official Telegram channel: @RecruitmentAlertch, run by our bot @govalerts_bot. Every alert there links to the official announcement. We never accept payments and never ask for money in private messages.

---

### 6. Grammatical Errors and Unprofessional Formatting
Official announcements from federal agencies pass through corporate communications and legal vetting. Fraudulent websites are usually rushed and filled with spelling mistakes, awkward phrasing, and mismatched agency logos.

Look out for strange capitalization, bad English, or obsolete logos (such as using the old NNPC Corporation emblem instead of NNPC Limited).

---

### 7. Demanding Your ATM Card PIN or BVN Details
No job application form requires your Bank Verification Number (BVN), ATM Card Number, Expiry Date, or CVV. Fake recruitment websites use form fields to steal your banking credentials and drain your bank account.

---

### Summary Checklist for NNPC Job Seekers
Before applying or sharing any recruitment link on social media:
1. **Verify the URL:** Is it \`nnpcgroup.com\`? Check our [NNPC portal page](/agencies/nnpc).
2. **Check the Fee:** Is it free? (It must be).
3. **Confirm or report:** Check the live status on our [NNPC page](/agencies/nnpc), and if you see a suspicious portal, [report it here](/contact).

### Sources
- Nigerian National Petroleum Company Limited official site: https://www.nnpcgroup.com
- RecruitmentAlert NNPC portal record: /agencies/nnpc

Last checked: 15 December 2026.
`
  },
  {
    slug: "official-gov-ng-recruitment-portals-the-verified-list-for-2026",
    title: "Official gov.ng recruitment portals — the verified list for 2026",
    excerpt: "The master verified directory of official Nigerian federal agency recruitment portals. Bookmark this page to avoid fake job sites.",
    date: "26 July 2026",
    published_date: "2026-07-26T10:00:00Z",
    author: "Shamsuddeen Yusuf",
    category: "recruitment",
    category_display: "Recruitment Guides",
    meta_description: "The master verified directory of official Nigerian federal agency recruitment portals. Bookmark this page to avoid fake job sites.",
    content: `One of the most effective ways to protect yourself from recruitment scams in Nigeria is knowing the exact official portal address for every Federal Ministry, Department, and Agency (MDA).

Scammers build look-alike websites with URLs like \`customs-recruitment.com\` or \`efcc-jobs.ng\` to trap job seekers. To help Nigerian job seekers navigate authentic civil service recruitments, RecruitmentAlert keeps a directory of official federal agency portal endpoints. Below are 12 key portals for 2026, grouped by sector.

Below is the verified master list for 2026 grouped by federal sector.

---

### Security, Armed Forces & Law Enforcement MDAs

1. **Nigeria Police Force (NPF) / Police Service Commission**
   - Official Portal: [https://npfrecruitment.gov.ng](https://npfrecruitment.gov.ng) (and PSC portal [https://recruitment.psc.gov.ng](https://recruitment.psc.gov.ng))
   - Sector: Defense & Law Enforcement
   - Key Information: Constable and specialist intake notices are published on the official NPF and PSC recruitment portals. Recruitment is completely free.

2. **Economic and Financial Crimes Commission (EFCC)**
   - Official Portal: [https://www.efcc.gov.ng](https://www.efcc.gov.ng)
   - Sector: Anti-Corruption & Intelligence
   - Key Information: Detective Superintendent and Inspectorate Cadre intake notices are published on the main domain.

3. **Nigeria Customs Service (NCS)**
   - Official Portal: [https://customs.gov.ng](https://customs.gov.ng)
   - Sector: Revenue & Border Security
   - Key Information: Support Superintendent and Inspectorate cadres. Always confirm on \`customs.gov.ng\`.

4. **Nigeria Immigration Service (NIS) / CDCFIB**
   - Official Portal: [https://cdcfib.career](https://cdcfib.career)
   - Sector: Civil Defence, Correctional, Fire & Immigration Services Board
   - Key Information: Joint recruitment portal for NIS, NSCDC, NCoS, and Federal Fire Service.

5. **National Drug Law Enforcement Agency (NDLEA)**
   - Official Portal: [https://www.ndlea.gov.ng](https://www.ndlea.gov.ng)
   - Sector: Narcotics & Law Enforcement

---

### Federal Ministries & Civil Service Commission

6. **Federal Civil Service Commission (FCSC)**
   - Official Portal: [https://www.fedcivilservice.gov.ng](https://www.fedcivilservice.gov.ng)
   - Sector: Federal Civil Service Administration
   - Key Information: Manages core recruitment into Federal Ministries (Education, Health, Works, Water Resources).

7. **Teachers' Registration Council of Nigeria (TRCN)**
   - Official Portal: [https://trcn.gov.ng](https://trcn.gov.ng)
   - Sector: Professional Education Vetting

8. **Universal Basic Education Commission (UBEC)**
   - Official Portal: [https://ubec.gov.ng](https://ubec.gov.ng)
   - Sector: Basic Education Development

---

### Financial, Revenue & Energy Institutions

9. **Nigerian National Petroleum Company Limited (NNPC)**
   - Official Portal: [https://www.nnpcgroup.com](https://www.nnpcgroup.com)
   - Sector: Energy & Oil

10. **Nigeria Revenue Service (NRS — formerly FIRS)**
    - Official Portal: Confirm current recruitment links on the [NRS agency page](/agencies/nrs) (transitioned from the former Federal Inland Revenue Service; check \`nrs.gov.ng\` and legacy \`firs.gov.ng\` notices directly before applying — updated 15 December 2026)
    - Sector: Federal Tax & Revenue

11. **Central Bank of Nigeria (CBN)**
    - Official Portal: [https://www.cbn.gov.ng](https://www.cbn.gov.ng)
    - Sector: Banking & Financial Regulation

12. **Nigerian Ports Authority (NPA)**
    - Official Portal: [https://nigerianports.gov.ng](https://nigerianports.gov.ng)
    - Sector: Maritime Infrastructure

---

### How RecruitmentAlert Checks Portal Endpoints

The portals listed here are verified against each organisation's official web presence and checked over HTTPS. For the full directory of 60+ Nigerian agencies, visit our [Agency Directory](/agencies) or [report a broken or fake link](/contact).

### Sources
- Official agency portals listed above and the [RecruitmentAlert Agency Directory](/agencies).

Last checked: 15 December 2026.
`
  },
  {
    slug: "why-legitimate-nigerian-government-jobs-never-ask-for-payment",
    title: "Why legitimate Nigerian government jobs never ask for payment",
    excerpt: "Understand federal civil service regulations, anti-graft laws, and why any job portal demanding money is guaranteed to be a scam.",
    date: "27 July 2026",
    published_date: "2026-07-27T10:00:00Z",
    author: "Shamsuddeen Yusuf",
    category: "recruitment",
    category_display: "Recruitment Guides",
    meta_description: "Understand federal civil service regulations, anti-graft laws, and why any job portal demanding money is guaranteed to be a scam.",
    content: `One of the most persistent lies told to Nigerian job seekers is that you must pay for a "scratch card", "processing pin", or "guarantor registration fee" to apply for a federal government job.

This article explains the legal and regulatory framework that governs recruitment into Federal Ministries, Departments, and Agencies (MDAs) in Nigeria, and why **any website demanding payment for a government job form is 100% fraudulent.**

---

### 1. Federal Civil Service Rules Explicitly Prohibit Application Fees
Under the **Public Service Rules (PSR)** and guidelines established by the Federal Civil Service Commission (FCSC), recruitment into the public service is funded through budgetary appropriations approved by the National Assembly.

Government agencies are allocated funds specifically for:
- Publishing recruitment notices in national newspapers.
- Developing and maintaining digital recruitment portals.
- Conducting computer-based aptitude tests (CBT).
- Conducting physical screening and documentation.

Because these operational costs are covered by public funds, agencies are legally prohibited from charging job applicants.

---

### 2. Equal Opportunity and National Character Principles
Section 14(3) of the 1999 Constitution of the Federal Republic of Nigeria mandates the **Federal Character Principle**, which guarantees equal employment opportunities for citizens across all 36 states and the FCT.

Charging application fees creates an economic barrier that discriminates against low-income citizens and unemployed graduates. To uphold constitutional fairness, all official application processes are open and free to all qualified Nigerians.

---

### 3. Common Tactics Used by Scam Portals
Fraudsters exploit the desperation of job seekers by inventing realistic-sounding fee justifications:

- *"₦3,000 for Portal Maintenance & CBT Slot Reservation"*
- *"₦5,000 for Medical Examination & Clearance Pin"*
- *"₦10,000 for Uniform Measurement & Biometric Verification"*

These fees are collected through personal bank accounts, fintech wallet apps (OPay, PalmPay, Moniepoint), or fake payment gateways. Once the money is sent, the scammers disappear or block the victim.

---

### 4. How Official Agencies Communicate
Genuine agencies publish recruitment drives through official channels:
- Official government websites ending in \`.gov.ng\`, accredited institution domains (\`.edu.ng\`), or official corporate domains (e.g. \`nnpcgroup.com\`).
- Verified social media handles (Twitter/X, LinkedIn) with official verification checkmarks.
- National daily newspapers (Daily Trust, Punch, Vanguard, The Guardian) and Federal Character Commission notices.

They will never contact you via private WhatsApp messages, personal Gmail addresses, or unofficial Telegram groups demanding money for "guaranteed placement". If someone asks you to pay for a government job, [report the link on our contact page](/contact).

### Sources
- Public Service Rules (PSR), Federal Civil Service Commission: https://www.fedcivilservice.gov.ng
- Constitution of the Federal Republic of Nigeria 1999 (Section 14(3), Federal Character Principle)

Last verified: 15 December 2026.
`
  }
];

// Read time is derived from each article's body text with one formula
// (word count ÷ 200, rounded up, minimum 1 minute) so the same article
// always shows the same read time wherever it appears.
for (const post of blogPosts) {
  post.readTime = formatReadTime(post.content);
}
