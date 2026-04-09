import { NextRequest, NextResponse } from "next/server";
import Anthropic from "@anthropic-ai/sdk";

const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

export async function POST(req: NextRequest) {
  try {
    const { tasks, categories } = await req.json();

    if (!tasks?.length || !categories?.length) {
      return NextResponse.json({ assignments: [] });
    }

    const message = await anthropic.messages.create({
      model: "claude-sonnet-4-20250514",
      max_tokens: 1024,
      messages: [
        {
          role: "user",
          content: `You are a task categorizer. Given these categories and tasks, assign each task to the most appropriate category.

Categories:
${categories.map((c: { id: string; name: string }) => `- ${c.id}: ${c.name}`).join("\n")}

Tasks:
${tasks.map((t: { id: string; title: string; source: string }) => `- ${t.id}: "${t.title}" (source: ${t.source})`).join("\n")}

Return ONLY a JSON array of objects with "task_id" and "category_id". If a task doesn't clearly fit any category, use an empty string for category_id. No markdown, no explanation, just the JSON array.`,
        },
      ],
    });

    const text = message.content[0].type === "text" ? message.content[0].text : "";
    const assignments = JSON.parse(text);

    return NextResponse.json({ assignments });
  } catch (error) {
    console.error("Categorize error:", error);
    return NextResponse.json({ error: "Failed to categorize" }, { status: 500 });
  }
}
