import { Bot, webhookCallback } from "grammy";
import { db, alerts, agencies } from "../db/index";
import { eq, desc } from "drizzle-orm";

const token = process.env.TELEGRAM_BOT_TOKEN;
export const bot = token ? new Bot(token) : null;

if (bot) {
  bot.command("start", async (ctx) => {
    await ctx.reply(
      `🇳🇬 *Welcome to RecruitmentAlert*\n\n` +
      `We publish Nigerian government recruitment alerts checked by hand against the official source, to protect citizens from scams.\n\n` +
      `*Commands:*\n` +
      `• /latest - View recent checked public sector recruitments\n` +
      `• /agencies - View agencies we track\n` +
      `• /verify <url> - Verify if a job portal link is official\n` +
      `• /help - Learn how we verify announcements\n\n` +
      `_RecruitmentAlert is free and evidence-first._`,
      { parse_mode: "Markdown" }
    );
  });

  bot.command("latest", async (ctx) => {
    try {
      const recentAlerts = await db
        .select({
          id: alerts.id,
          title: alerts.title,
          positions: alerts.positions,
          deadline: alerts.deadline,
          sourceUrl: alerts.sourceUrl,
          trustScore: alerts.trustScore,
          agencyName: agencies.name,
        })
        .from(alerts)
        .leftJoin(agencies, eq(alerts.agencyId, agencies.id))
        .where(eq(alerts.status, "APPROVED"))
        .orderBy(desc(alerts.createdAt))
        .limit(5);

      if (!recentAlerts.length) {
        await ctx.reply("No new checked recruitments right now.");
        return;
      }

      let message = `🛡️ *Latest Checked Government Recruitments:*\n\n`;
      for (const item of recentAlerts) {
        message += `🏛️ *${item.agencyName || "Federal Agency"}*\n`;
        message += `📌 *${item.title}*\n`;
        if (item.positions) message += `💼 Positions: ${item.positions}\n`;
        if (item.deadline) message += `⏳ Deadline: ${item.deadline}\n`;
        message += `🔒 Trust score: *${item.trustScore}%*${item.trustScore >= 90 ? " (verified official)" : item.trustScore >= 70 ? " (likely official, not fully verified)" : " (unconfirmed)"}\n`;
        message += `🔗 [Apply on Official Portal](${item.sourceUrl})\n\n`;
      }

      await ctx.reply(message, { parse_mode: "Markdown", disable_web_page_preview: true });
    } catch (err: any) {
      console.error("Error in /latest:", err);
      await ctx.reply("Could not retrieve latest alerts. Please try again in a moment.");
    }
  });

  bot.command("agencies", async (ctx) => {
    try {
      const agencyList = await db
        .select({ name: agencies.name, acronym: agencies.acronym, category: agencies.category })
        .from(agencies)
        .where(eq(agencies.isActive, true))
        .limit(15);

      let msg = `🏛️ *Agencies tracked (${agencyList.length} shown):*\n\n`;
      for (const a of agencyList) {
        msg += `• *${a.acronym}* - ${a.name} (${a.category})\n`;
      }
      msg += `\n_View all agencies on https://www.recruitmentalert.com.ng/agencies_`;
      await ctx.reply(msg, { parse_mode: "Markdown" });
    } catch (err) {
      await ctx.reply("Failed to load agencies list.");
    }
  });

  bot.command("verify", async (ctx) => {
    const text = ctx.message?.text || "";
    const url = text.replace("/verify", "").trim();

    if (!url) {
      await ctx.reply("Please provide a link to verify:\nExample: `/verify https://customs.gov.ng`", { parse_mode: "Markdown" });
      return;
    }

    let host = "";
    try { host = new URL(url.startsWith("http") ? url : `https://${url}`).hostname.toLowerCase(); } catch { host = ""; }
    if (!host) {
      await ctx.reply("That does not look like a valid link. Send the full portal URL.", { parse_mode: "Markdown" });
      return;
    }
    // Check against the agency official-domain registry first. A .gov.ng
    // host is a strong signal but not proof by itself; some official
    // portals live on agency domains outside .gov.ng (e.g. NNPC's
    // careers.nnpcgroup.com), so non-.gov.ng is not automatically a scam.
    const agencyRows = await db.select({ acronym: agencies.acronym, officialDomains: agencies.officialDomains }).from(agencies).catch(() => []);
    const matched = agencyRows.find((a) => {
      const raw = String(a.officialDomains || "");
      let domains: string[] = [];
      try { const parsed = JSON.parse(raw); if (Array.isArray(parsed)) domains = parsed.map(String); } catch { domains = raw.split(",").map((d) => d.trim()); }
      return domains.some((d) => { const dd = d.toLowerCase().replace(/^www\./, ""); return host === dd || host.endsWith("." + dd); });
    });
    if (matched) {
      await ctx.reply(`✅ *REGISTERED OFFICIAL DOMAIN*\n\n\`${host}\` is in our registry as an official domain for *${matched.acronym}*. Still confirm the announcement on that site and never pay to apply.`, { parse_mode: "Markdown" });
    } else if (host.endsWith(".gov.ng")) {
      await ctx.reply(`🟡 *GOVERNMENT DOMAIN — CONFIRM THE ANNOUNCEMENT*\n\n\`${host}\` is a .gov.ng domain, which is a strong official signal, but it is not in our agency registry. Confirm the recruitment on the agency's own site before applying, and never pay to apply.`, { parse_mode: "Markdown" });
    } else {
      await ctx.reply(`⚠️ *NOT IN OUR OFFICIAL REGISTRY*\n\n\`${host}\` does not match any agency domain we have registered. Some official portals use agency domains outside .gov.ng, so check the agency's official website for this link before trusting it. Never pay money to apply.`, { parse_mode: "Markdown" });
    }
  });
}

export async function broadcastAlert(alertTitle: string, agencyName: string, sourceUrl: string, trustScore: number) {
  const channelId = process.env.TELEGRAM_CHANNEL_ID;
  if (!bot || !channelId) return;

  const msg =
    `🚨 *NEW RECRUITMENT ALERT*\n\n` +
    `🏛️ *Agency:* ${agencyName}\n` +
    `📌 *Announcement:* ${alertTitle}\n` +
    `🛡️ *Trust score:* ${trustScore}%${trustScore >= 90 ? " (verified official source)" : trustScore >= 70 ? " (likely official, not fully verified)" : " (unconfirmed)"}\n\n` +
    `👉 [Apply on Official Government Portal](${sourceUrl})\n\n` +
    `_RecruitmentAlert • Evidence-first verification_`;

  try {
    await bot.api.sendMessage(channelId, msg, { parse_mode: "Markdown", disable_web_page_preview: true });
  } catch (err) {
    console.error("Failed to broadcast alert to Telegram channel:", err);
  }
}


export async function broadcastMessage(subject: string, text: string) {
  const channelId = process.env.TELEGRAM_CHANNEL_ID;
  if (!bot || !channelId) {
    throw new Error("Telegram broadcast is not configured: TELEGRAM_BOT_TOKEN or TELEGRAM_CHANNEL_ID is missing.");
  }
  const heading = (subject || "").trim();
  const body = (text || "").trim();
  if (!body) {
    throw new Error("Broadcast message text is required.");
  }
  // Characters such as * _ ` [ ] ( ) can break Telegram's Markdown parsing
  // and get the message rejected. If the subject or body contains any of
  // them, send plain text instead of risking a rejected / garbled message.
  const markdownUnsafe = /[*_`\[\]()]/;
  const useMarkdown = !markdownUnsafe.test(heading) && !markdownUnsafe.test(body);
  const message = useMarkdown
    ? heading
      ? `*${heading}*\n\n${body}`
      : body
    : heading
      ? `${heading}\n\n${body}`
      : body;
  try {
    const sent = await bot.api.sendMessage(
      channelId,
      message,
      useMarkdown
        ? { parse_mode: "Markdown", disable_web_page_preview: true }
        : { disable_web_page_preview: true },
    );
    return sent.message_id;
  } catch (err) {
    console.error("Failed to post broadcast to Telegram channel:", err);
    throw err;
  }
}
