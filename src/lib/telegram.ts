import type { ApplicationForm } from "./application-display";
import type { CmsEnv } from "./cms/types";

const FORM_LABELS: Record<ApplicationForm, string> = {
  book: "BOOK NOW",
  signup: "SIGN UP",
  tv: "TV",
};

type LeadNotification = {
  form: ApplicationForm;
  name: string;
  phone: string;
  email: string;
  service: string;
  zip: string;
};

function telegramEnabled(env: CmsEnv) {
  const flag = (env.TELEGRAM_ENABLED ?? "").trim().toLowerCase();
  return flag === "1" || flag === "true" || flag === "yes" || flag === "on";
}

function telegramDestinations(env: CmsEnv) {
  if (!telegramEnabled(env)) return [];

  return [
    { label: "primary", token: env.TELEGRAM_BOT_TOKEN?.trim(), chatId: env.TELEGRAM_CHAT_ID?.trim() },
    { label: "secondary", token: env.TELEGRAM_BOT_TOKEN_SECONDARY?.trim(), chatId: env.TELEGRAM_CHAT_ID_SECONDARY?.trim() },
  ];
}

export function formatLeadTelegramMessage(lead: LeadNotification) {
  const title = FORM_LABELS[lead.form] ?? "LEAD";
  return [
    `🔔 NEW LEAD — ${title}`,
    "",
    `👤 Name: ${lead.name || "—"}`,
    `📞 Phone: ${lead.phone || "—"}`,
    `✉️ Email: ${lead.email || "—"}`,
    `🔧 Service: ${lead.service || "—"}`,
    `📍 ZIP: ${lead.zip || "—"}`,
  ].join("\n");
}

async function sendLeadTelegramNotification(token: string, chatId: string, text: string) {
  const response = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    signal: AbortSignal.timeout(8000),
    body: JSON.stringify({
      chat_id: chatId,
      text,
      disable_web_page_preview: true,
    }),
  });

  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const result = await response.json() as { ok?: boolean };
  if (!result.ok) throw new Error("Telegram rejected the notification");
}

/** Awaited after the lead is stored. Each destination is independent of the others. */
export async function notifyNewApplication(env: CmsEnv, lead: LeadNotification) {
  const text = formatLeadTelegramMessage(lead);
  await Promise.all(telegramDestinations(env).map(async ({ label, token, chatId }) => {
    if (!token || !chatId) {
      if (token || chatId) console.error(`Telegram ${label} destination is incomplete`);
      return;
    }
    try {
      await sendLeadTelegramNotification(token, chatId, text);
    } catch {
      // Network errors can include the request URL, which contains the bot token.
      console.error(`Telegram ${label} lead notification failed`);
    }
  }));
}
