// app/api/notify-auth/route.ts
import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";

const TELEGRAM_TOKEN = process.env.TELEGRAM_BOT_TOKEN!;
const TELEGRAM_CHAT_ID = process.env.TELEGRAM_CHAT_ID!;
const AUTH_NOTIFY_SECRET = process.env.AUTH_NOTIFY_SECRET!;

async function sendTelegram(text: string) {
  const url = `https://api.telegram.org/bot${TELEGRAM_TOKEN}/sendMessage`;
  const body = {
    chat_id: TELEGRAM_CHAT_ID,
    text,
    parse_mode: "Markdown",
  };

  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    const t = await res.text();
    throw new Error("Telegram API error: " + t);
  }
}

export async function POST(req: NextRequest) {
  try {
    const incomingSecret = req.headers.get("x-webhook-secret") ?? "";
    // Basic check:
    if (!AUTH_NOTIFY_SECRET || incomingSecret !== AUTH_NOTIFY_SECRET) {
      return NextResponse.json({ error: "unauthorized" }, { status: 401 });
    }

    const payload = await req.json();

    const ip =
      req.headers.get("x-forwarded-for")?.split(",")[0] ??
      req.headers.get("x-real-ip") ??
      req.ip ??
      "unknown";

    const { event, user, timestamp } = payload as {
      event: "login" | "logout" | "register";
      user: { id: string; email?: string | null; created_at?: string | null };
      timestamp: string;
    };

    const timeStr = new Date(timestamp).toLocaleString();

    let title = "🔔 User Event";
    if (event === "login") title = "🔔 User Login";
    if (event === "logout") title = "🚪 User Logout";
    if (event === "register") title = "🆕 New User Registered";

    // Build message - use Markdown safe formatting
    const lines = [
      `${title}`,
      ``,
      `*ID:* \`${user.id}\``,
    ];
    if (user.email) lines.push(`*Email:* ${escapeMarkdown(user.email)}`);
    if (user.created_at) lines.push(`*Created:* ${user.created_at}`);
    lines.push(`*Time:* ${timeStr}`);
    lines.push(`*IP:* \`${ip}\``);

    const text = lines.join("\n");

    await sendTelegram(text);

    return NextResponse.json({ ok: true });
  } catch (err: any) {
    console.error("notify-auth error:", err);
    return NextResponse.json({ error: String(err?.message ?? err) }, { status: 500 });
  }
}

function escapeMarkdown(s: string) {
  // Minimal Telegram MarkdownV2 escaping (we used Markdown not V2, but escape some chars)
  return s.replace(/([_*[\]()~`>#+-=|{}.!])/g, "\\$1");
}

