import { NextResponse } from "next/server";
import { heuristicAnalyze, normalizeGeminiClip } from "@/lib/analyzer";
import { saveProjectIfConfigured } from "@/lib/supabase-rest";
import type { AnalyzeRequest, ClipCandidate } from "@/lib/types";

export const runtime = "nodejs";

const GEMINI_MODEL = process.env.GEMINI_MODEL || "gemini-2.5-flash";

export async function POST(request: Request) {
  const body = (await request.json()) as AnalyzeRequest;
  if (!body.transcript?.trim()) {
    return NextResponse.json({ error: "Transcript is required. Upload SRT/VTT/TXT or paste transcript text." }, { status: 422 });
  }

  const fallback = heuristicAnalyze(body.project_title || "Untitled Project", body.transcript, body.clip_duration?.min ?? 20, body.clip_duration?.max ?? 60);
  const apiKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_GEMINI_API_KEY || process.env.GOOGLE_API_KEY;

  if (!apiKey) {
    await saveProjectIfConfigured({
      projectId: fallback.project_id,
      title: body.project_title || "Untitled Project",
      provider: fallback.provider,
      clips: fallback.clips
    });
    return NextResponse.json(fallback);
  }

  try {
    const prompt = buildPrompt(body);
    const geminiResponse = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${apiKey}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ role: "user", parts: [{ text: prompt }] }],
        generationConfig: {
          temperature: 0.35,
          responseMimeType: "application/json"
        }
      })
    });

    if (!geminiResponse.ok) {
      const detail = await geminiResponse.text();
      return NextResponse.json({
        ...fallback,
        warning: `Gemini request failed, heuristic fallback used. ${detail.slice(0, 240)}`
      });
    }

    const payload = await geminiResponse.json();
    const text = payload.candidates?.[0]?.content?.parts?.[0]?.text ?? "{}";
    const parsed = JSON.parse(text) as { clips?: Partial<ClipCandidate>[] };
    const clips = (parsed.clips ?? [])
      .slice(0, 10)
      .map((clip, index) => normalizeGeminiClip(clip, index, fallback.transcript_segments))
      .filter((clip) => clip.end_time > clip.start_time);

    const result = {
      project_id: fallback.project_id,
      provider: "gemini" as const,
      clips: clips.length ? clips : fallback.clips,
      transcript_segments: fallback.transcript_segments
    };

    await saveProjectIfConfigured({
      projectId: result.project_id,
      title: body.project_title || "Untitled Project",
      provider: result.provider,
      clips: result.clips
    });

    return NextResponse.json(result);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown Gemini error";
    return NextResponse.json({
      ...fallback,
      warning: `Gemini parsing failed, heuristic fallback used. ${message}`
    });
  }
}

function buildPrompt(body: AnalyzeRequest) {
  return `You are an expert short-form video editor and monetization analyst.

Analyze this transcript and return only valid JSON with this exact shape:
{
  "clips": [
    {
      "title": "short upload-ready title",
      "start_time": 0,
      "end_time": 30,
      "transcript": "clip transcript excerpt",
      "scores": {
        "viral": 0,
        "rpm_potential": 0,
        "retention": 0,
        "hook": 0,
        "brand_safety": 0
      },
      "ai_reason": "Use the words viral potential and RPM potential. Never guarantee revenue or performance.",
      "crop": { "x": 0.5, "y": 0.48, "zoom": 1.15, "mode": "speaker" },
      "subtitle_config": {
        "template_id": "bold_viral",
        "base_color": "#FFFFFF",
        "highlight_color": "#FFD43B",
        "stroke": "#050505",
        "animation": "karaoke_pop"
      }
    }
  ]
}

Rules:
- Generate 5 to 10 clips.
- Clip duration must be between ${body.clip_duration?.min ?? 20} and ${body.clip_duration?.max ?? 60} seconds where possible.
- Prioritize complete thoughts, first-three-second hook potential, business/high advertiser-intent keywords, and brand safety.
- Use "RPM potential", never "guaranteed RPM" or guaranteed income.
- Language target: ${body.language}.
- Platforms: ${body.target_platforms.join(", ")}.

Transcript:
${body.transcript.slice(0, 45000)}`;
}

