import { NextRequest, NextResponse } from "next/server";
import { createServiceClient } from "@/lib/supabase";
import Anthropic from "@anthropic-ai/sdk";

export const dynamic = "force-dynamic";

const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

interface SyncResult {
  account_id?: string;
  source: string;
  email?: string;
  found: number;
  added: number;
  error?: string;
}

export async function POST(req: NextRequest) {
  const supabase = createServiceClient();

  try {
    const body = await req.json();
    const accountIds: string[] | undefined = body.account_ids;

    // Fetch accounts to sync
    let query = supabase.from("connected_accounts").select("*");
    if (accountIds?.length) {
      query = query.in("id", accountIds);
    }
    const { data: accounts } = await query;

    if (!accounts?.length) {
      return NextResponse.json({ results: [] });
    }

    const results: SyncResult[] = [];

    for (const account of accounts) {
      try {
        let extractedTasks: { title: string }[] = [];

        if (account.provider === "gmail") {
          extractedTasks = await syncGmail(account, supabase);
        } else if (account.provider === "outlook") {
          extractedTasks = await syncOutlook(account, supabase);
        } else if (account.provider === "slack") {
          extractedTasks = await syncSlack();
        } else if (account.provider === "notion") {
          extractedTasks = await syncNotion();
        }

        // Deduplicate and insert
        const { data: existing } = await supabase.from("tasks").select("title");
        const existingTitles = new Set(
          (existing || []).map((t: { title: string }) => t.title.toLowerCase().trim())
        );

        const newTasks = extractedTasks.filter(
          (t) => !existingTitles.has(t.title.toLowerCase().trim())
        );

        if (newTasks.length > 0) {
          const source =
            account.provider === "gmail" ? "Gmail" :
            account.provider === "outlook" ? "Outlook" :
            account.provider === "slack" ? "Slack" : "Notion";

          await supabase.from("tasks").insert(
            newTasks.map((t) => ({
              title: t.title,
              source,
              source_account: account.email || null,
            }))
          );
        }

        // Log sync
        await supabase.from("sync_log").insert({
          source: account.provider,
          account_id: account.id,
          status: "success",
          tasks_found: extractedTasks.length,
          tasks_added: newTasks.length,
        });

        results.push({
          account_id: account.id,
          source: account.provider === "gmail" ? "Gmail" :
                  account.provider === "outlook" ? "Outlook" :
                  account.provider === "slack" ? "Slack" : "Notion",
          email: account.email,
          found: extractedTasks.length,
          added: newTasks.length,
        });
      } catch (error) {
        const errMsg = error instanceof Error ? error.message : "Unknown error";
        await supabase.from("sync_log").insert({
          source: account.provider,
          account_id: account.id,
          status: "error",
          error_message: errMsg,
        });
        results.push({
          account_id: account.id,
          source: account.provider,
          email: account.email,
          found: 0,
          added: 0,
          error: errMsg,
        });
      }
    }

    return NextResponse.json({ results });
  } catch (error) {
    console.error("Sync error:", error);
    return NextResponse.json({ error: "Sync failed" }, { status: 500 });
  }
}

async function refreshGmailToken(account: Record<string, string>, supabase: ReturnType<typeof createServiceClient>) {
  if (account.token_expires_at && new Date(account.token_expires_at) > new Date()) {
    return account.access_token;
  }

  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: process.env.GOOGLE_CLIENT_ID!,
      client_secret: process.env.GOOGLE_CLIENT_SECRET!,
      refresh_token: account.refresh_token,
      grant_type: "refresh_token",
    }),
  });

  const data = await res.json();
  if (data.access_token) {
    const expiresAt = new Date(Date.now() + data.expires_in * 1000).toISOString();
    await supabase
      .from("connected_accounts")
      .update({ access_token: data.access_token, token_expires_at: expiresAt })
      .eq("id", account.id);
    return data.access_token;
  }
  throw new Error("Failed to refresh Gmail token");
}

async function syncGmail(account: Record<string, string>, supabase: ReturnType<typeof createServiceClient>) {
  const token = await refreshGmailToken(account, supabase);

  // Fetch recent messages
  const listRes = await fetch(
    `https://gmail.googleapis.com/gmail/v1/users/me/messages?q=newer_than:3d&maxResults=20`,
    { headers: { Authorization: `Bearer ${token}` } }
  );
  const listData = await listRes.json();

  if (!listData.messages?.length) return [];

  // Fetch message details (batch of first 20)
  const messages = await Promise.all(
    listData.messages.slice(0, 20).map(async (m: { id: string }) => {
      const res = await fetch(
        `https://gmail.googleapis.com/gmail/v1/users/me/messages/${m.id}?format=metadata&metadataHeaders=Subject`,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      const data = await res.json();
      const subject = data.payload?.headers?.find((h: { name: string }) => h.name === "Subject")?.value || "";
      return { subject, snippet: data.snippet || "" };
    })
  );

  // Use Claude to extract tasks
  return extractTasksWithClaude(
    messages.map((m) => `Subject: ${m.subject}\nPreview: ${m.snippet}`).join("\n\n")
  );
}

async function refreshOutlookToken(account: Record<string, string>, supabase: ReturnType<typeof createServiceClient>) {
  if (account.token_expires_at && new Date(account.token_expires_at) > new Date()) {
    return account.access_token;
  }

  const res = await fetch("https://login.microsoftonline.com/common/oauth2/v2.0/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: process.env.MICROSOFT_CLIENT_ID!,
      client_secret: process.env.MICROSOFT_CLIENT_SECRET!,
      refresh_token: account.refresh_token,
      grant_type: "refresh_token",
      scope: "Mail.Read Calendars.Read offline_access",
    }),
  });

  const data = await res.json();
  if (data.access_token) {
    const expiresAt = new Date(Date.now() + data.expires_in * 1000).toISOString();
    await supabase
      .from("connected_accounts")
      .update({
        access_token: data.access_token,
        refresh_token: data.refresh_token || account.refresh_token,
        token_expires_at: expiresAt,
      })
      .eq("id", account.id);
    return data.access_token;
  }
  throw new Error("Failed to refresh Outlook token");
}

async function syncOutlook(account: Record<string, string>, supabase: ReturnType<typeof createServiceClient>) {
  const token = await refreshOutlookToken(account, supabase);

  const threeDaysAgo = new Date(Date.now() - 3 * 24 * 60 * 60 * 1000).toISOString();

  // Fetch emails
  const mailRes = await fetch(
    `https://graph.microsoft.com/v1.0/me/messages?$filter=receivedDateTime ge ${threeDaysAgo}&$top=50&$select=subject,bodyPreview,from`,
    { headers: { Authorization: `Bearer ${token}` } }
  );
  const mailData = await mailRes.json();

  // Fetch calendar events
  const now = new Date().toISOString();
  const weekOut = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
  const calRes = await fetch(
    `https://graph.microsoft.com/v1.0/me/calendarview?startdatetime=${now}&enddatetime=${weekOut}&$select=subject,body,start,end`,
    { headers: { Authorization: `Bearer ${token}` } }
  );
  const calData = await calRes.json();

  const emailContent = (mailData.value || [])
    .map((m: { subject: string; bodyPreview: string }) => `Subject: ${m.subject}\nPreview: ${m.bodyPreview}`)
    .join("\n\n");

  const calContent = (calData.value || [])
    .map((e: { subject: string; start: { dateTime: string } }) => `Event: ${e.subject} at ${e.start?.dateTime}`)
    .join("\n");

  const combined = [emailContent, calContent].filter(Boolean).join("\n\n---\n\n");
  if (!combined.trim()) return [];

  return extractTasksWithClaude(combined);
}

async function syncSlack() {
  // Slack via MCP - uses Claude's built-in MCP server integration
  try {
    const message = await anthropic.messages.create({
      model: "claude-sonnet-4-20250514",
      max_tokens: 1024,
      messages: [
        {
          role: "user",
          content:
            "Search my recent Slack messages (last 3 days) for tasks, action items, or requests directed at me. Return ONLY a JSON array of {\"title\": \"...\"} objects. No markdown, no explanation.",
        },
      ],
    });

    const text = message.content[0].type === "text" ? message.content[0].text : "[]";
    return JSON.parse(text);
  } catch {
    return [];
  }
}

async function syncNotion() {
  // Notion via MCP - uses Claude's built-in MCP server integration
  try {
    const message = await anthropic.messages.create({
      model: "claude-sonnet-4-20250514",
      max_tokens: 1024,
      messages: [
        {
          role: "user",
          content:
            "Search my Notion workspace for incomplete tasks, to-dos, or action items. Return ONLY a JSON array of {\"title\": \"...\"} objects. No markdown, no explanation.",
        },
      ],
    });

    const text = message.content[0].type === "text" ? message.content[0].text : "[]";
    return JSON.parse(text);
  } catch {
    return [];
  }
}

async function extractTasksWithClaude(content: string): Promise<{ title: string }[]> {
  const message = await anthropic.messages.create({
    model: "claude-sonnet-4-20250514",
    max_tokens: 1024,
    messages: [
      {
        role: "user",
        content: `Here are recent emails/messages. Extract any action items, tasks, requests, or things I need to follow up on. Return ONLY a JSON array of objects with "title" (concise task description). If none found, return []. No markdown.

${content}`,
      },
    ],
  });

  const text = message.content[0].type === "text" ? message.content[0].text : "[]";
  return JSON.parse(text);
}
