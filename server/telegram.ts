import { Bot, webhookCallback } from "grammy";
import { db, alerts, agencies } from "../db/index";
import { eq, desc } from "drizzle-orm";
import { escapeTelegramMarkdown } from "../src/lib/telegramMarkdown";

const token = process.env.TELEGRAM_BOT_TOKEN;

const esc = escapeTelegramMarkdown;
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
        message += `🏛️ *${esc(item.agencyName || "Federal Agency")}*\n`;
        message += `📌 *${esc(item.title)}*\n`;
        if (item.positions) message += `💼 Positions: ${esc(item.positions)}\n`;
        if (item.deadline) message += `⏳ Deadline: ${esc(item.deadline)}\n`;
        message += `🔒 Trust score: *${item.trustScore}%*${item.trustScore >= 70 ? " (likely official, not fully verified)" : " (unconfirmed)"}\n`;
        message += `🔗 [Apply on Official Portal](${String(item.sourceUrl || "").replace(/\)/g, "%29")})\n\n`;
      }

      await ctx.reply(message, { parse_mode: "Markdown", link_preview_options: { is_disabled: true } });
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
        msg += `• *${esc(a.acronym)}* - ${esc(a.name)} (${esc(a.category)})\n`;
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
      await ctx.reply(`✅ *REGISTERED OFFICIAL DOMAIN*\n\n\`${host}\` is in our registry as an official domain for *${esc(matched.acronym)}*. Still confirm the announcement on that site and never pay to apply.`, { parse_mode: "Markdown" });
    } else if (host.endsWith(".gov.ng")) {
      await ctx.reply(`🟡 *GOVERNMENT DOMAIN — CONFIRM THE ANNOUNCEMENT*\n\n\`${host}\` is a .gov.ng domain, which is a strong official signal, but it is not in our agency registry. Confirm the recruitment on the agency's own site before applying, and never pay to apply.`, { parse_mode: "Markdown" });
    } else {
      await ctx.reply(`⚠️ *NOT IN OUR OFFICIAL REGISTRY*\n\n\`${host}\` does not match any agency domain we have registered. Some official portals use agency domains outside .gov.ng, so check the agency's official website for this link before trusting it. Never pay money to apply.`, { parse_mode: "Markdown" });
    }
  });
}

// Broadcast a published alert to the Telegram channel. The link goes
// to OUR job page, never directly to the official portal (standing
// rule) — the official apply link lives on our page. Returns a
// result object instead of failing silently, so the admin publish
// button can report exactly what happened. dryRun builds the message
// without sending (used by local tests; never spams the channel).
export async function broadcastAlert(
  alertTitle: string,
  agencyName: string,
  jobPageUrl: string,
  trustScore: number,
  options: { dryRun?: boolean; deadline?: string | null } = {},
): Promise<{ sent: boolean; dryRun: boolean; messageId: number | null; detail: string }> {
  const channelId = process.env.TELEGRAM_CHANNEL_ID;
  const msg =
    `🚨 *NEW RECRUITMENT ALERT*\n\n` +
    `🏛️ *Agency:* ${esc(agencyName)}\n` +
    `📌 *Announcement:* ${esc(alertTitle)}\n` +
    (options.deadline ? `⏳ *Deadline:* ${esc(options.deadline)}\n` : "") +
    `🛡️ *Trust score:* ${trustScore}% — checked against the official source on our page\n\n` +
    `👉 [See details and how to apply](${jobPageUrl})\n\n` +
    `_RecruitmentAlert • Evidence-first verification_`;

  if (options.dryRun) {
    return { sent: false, dryRun: true, messageId: null, detail: `Dry run — message built, not sent:\n${msg}` };
  }
  if (!bot || !channelId) {
    return {
      sent: false,
      dryRun: false,
      messageId: null,
      detail: "Telegram broadcast is not configured: set TELEGRAM_BOT_TOKEN and TELEGRAM_CHANNEL_ID in the server environment.",
    };
  }
  try {
    const sent = await bot.api.sendMessage(channelId, msg, {
      parse_mode: "Markdown",
      link_preview_options: { is_disabled: true },
    });
    return { sent: true, dryRun: false, messageId: sent.message_id, detail: "Broadcast sent to Telegram channel." };
  } catch (err: any) {
    console.error("Failed to broadcast alert to Telegram channel:", err);
    return { sent: false, dryRun: false, messageId: null, detail: `Telegram broadcast failed: ${err?.message || err}` };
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
        ? { parse_mode: "Markdown", link_preview_options: { is_disabled: true } }
        : { link_preview_options: { is_disabled: true } },
    );
    return sent.message_id;
  } catch (err) {
    console.error("Failed to post broadcast to Telegram channel:", err);
    throw err;
  }
}
