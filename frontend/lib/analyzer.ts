import type { AnalyzeResponse, ClipCandidate, TranscriptSegment } from "./types";
import { parseTranscript } from "./transcript";

const HIGH_RPM_KEYWORDS = [
  "ai",
  "automation",
  "business",
  "saas",
  "finance",
  "investasi",
  "real estate",
  "career",
  "productivity",
  "tax",
  "legal",
  "marketing",
  "sales"
];

const HOOK_KEYWORDS = ["secret", "mistake", "never", "why", "how", "rahasia", "kesalahan", "kenapa", "cara", "jangan"];
const PROFANITY = ["damn", "shit", "fuck", "anjing", "bangsat", "kontol"];

export function heuristicAnalyze(projectTitle: string, transcript: string, minDuration = 20, maxDuration = 60): AnalyzeResponse {
  const segments = parseTranscript(transcript);
  const clips = buildHeuristicClips(segments, minDuration, maxDuration);
  return {
    project_id: slugId(projectTitle),
    provider: "heuristic",
    clips,
    transcript_segments: segments,
    warning: "Gemini API key is not configured, so the app used local heuristic analysis."
  };
}

export function buildHeuristicClips(segments: TranscriptSegment[], minDuration: number, maxDuration: number): ClipCandidate[] {
  const candidates: ClipCandidate[] = [];
  for (let i = 0; i < segments.length; i += 1) {
    let endIndex = i;
    while (endIndex < segments.length - 1 && segments[endIndex].end - segments[i].start < minDuration) {
      endIndex += 1;
    }
    while (endIndex < segments.length - 1 && segments[endIndex + 1].end - segments[i].start <= maxDuration) {
      const text = segments.slice(i, endIndex + 2).map((segment) => segment.text).join(" ");
      if (text.length > 520) break;
      endIndex += 1;
    }
    const group = segments.slice(i, endIndex + 1);
    if (!group.length) continue;
    const text = group.map((segment) => segment.text).join(" ");
    const scores = scoreText(text, i === 0);
    candidates.push({
      id: `clip-${i + 1}`,
      title: makeTitle(text, scores.rpm_potential),
      start_time: group[0].start,
      end_time: group[group.length - 1].end,
      transcript: text,
      scores,
      ai_reason: makeReason(scores),
      crop: { x: 0.5, y: 0.48, zoom: 1.15, mode: "speaker" },
      subtitle_config: {
        template_id: "bold_viral",
        base_color: "#FFFFFF",
        highlight_color: "#FFD43B",
        stroke: "#050505",
        animation: "karaoke_pop"
      }
    });
  }
  return candidates
    .sort((a, b) => b.scores.viral + b.scores.rpm_potential - (a.scores.viral + a.scores.rpm_potential))
    .slice(0, 8)
    .map((clip, index) => ({ ...clip, id: `clip-${index + 1}` }));
}

export function normalizeGeminiClip(raw: Partial<ClipCandidate>, index: number, segments: TranscriptSegment[]): ClipCandidate {
  const fallback = buildHeuristicClips(segments, 20, 60)[index] ?? buildHeuristicClips(segments, 20, 60)[0];
  const start = clamp(Number(raw.start_time ?? fallback?.start_time ?? 0), 0, Number.MAX_SAFE_INTEGER);
  const end = clamp(Number(raw.end_time ?? fallback?.end_time ?? start + 30), start + 8, start + 90);
  const transcript = String(raw.transcript ?? fallback?.transcript ?? "").slice(0, 1200);
  const scored = raw.scores ?? scoreText(transcript, index === 0);
  return {
    id: `clip-${index + 1}`,
    title: String(raw.title ?? fallback?.title ?? "High Potential Clip").slice(0, 90),
    start_time: Number(start.toFixed(2)),
    end_time: Number(end.toFixed(2)),
    transcript,
    scores: {
      viral: clampScore(scored.viral),
      rpm_potential: clampScore(scored.rpm_potential),
      retention: clampScore(scored.retention),
      hook: clampScore(scored.hook),
      brand_safety: clampScore(scored.brand_safety)
    },
    ai_reason: ensurePotentialLanguage(String(raw.ai_reason ?? fallback?.ai_reason ?? makeReason(scoreText(transcript, index === 0)))),
    crop: {
      x: clamp(Number(raw.crop?.x ?? 0.5), 0, 1),
      y: clamp(Number(raw.crop?.y ?? 0.48), 0, 1),
      zoom: clamp(Number(raw.crop?.zoom ?? 1.15), 1, 2.2),
      mode: raw.crop?.mode === "center" ? "center" : "speaker"
    },
    subtitle_config: raw.subtitle_config ?? {
      template_id: "bold_viral",
      base_color: "#FFFFFF",
      highlight_color: "#FFD43B",
      stroke: "#050505",
      animation: "karaoke_pop"
    }
  };
}

function scoreText(text: string, startsEarly: boolean) {
  const lowered = text.toLowerCase();
  const hookHits = HOOK_KEYWORDS.filter((keyword) => lowered.includes(keyword)).length;
  const rpmHits = HIGH_RPM_KEYWORDS.filter((keyword) => lowered.includes(keyword)).length;
  const unsafe = PROFANITY.some((term) => lowered.split(/\s+/).includes(term));
  const hook = clampScore(58 + hookHits * 10 + (startsEarly ? 10 : 0));
  const brandSafety = unsafe ? 64 : 96;
  const rpm = clampScore(42 + rpmHits * 8 + Math.round(brandSafety * 0.08));
  const retention = clampScore(Math.round((hook + 80 + (text.length < 650 ? 86 : 70)) / 3));
  const viral = clampScore(Math.round(hook * 0.3 + retention * 0.25 + 78 * 0.2 + 82 * 0.15 + brandSafety * 0.1));
  return { viral, rpm_potential: rpm, retention, hook, brand_safety: brandSafety };
}

function makeTitle(text: string, rpm: number) {
  if (rpm >= 78) return "High-RPM Potential Insight";
  if (/mistake|kesalahan/i.test(text)) return "The Mistake Worth Clipping";
  if (/secret|rahasia/i.test(text)) return "The Secret Hook";
  return "Viral Potential Clip";
}

function makeReason(scores: { hook: number; rpm_potential: number; brand_safety: number }) {
  const reasons = [];
  if (scores.hook >= 78) reasons.push("strong hook potential");
  if (scores.rpm_potential >= 72) reasons.push("high RPM potential keywords");
  if (scores.brand_safety >= 90) reasons.push("clean brand-safety signal");
  return `Selected for ${reasons.join(", ") || "complete thought structure"}. Scores are heuristic potential, not guaranteed performance or revenue.`;
}

function ensurePotentialLanguage(value: string) {
  if (/guarantee|guaranteed|pasti menghasilkan|jamin/i.test(value)) {
    return "Selected for strong viral/RPM potential signals. Scores are heuristic potential, not guaranteed performance or revenue.";
  }
  return value.includes("potential") ? value : `${value} Scores are potential estimates, not guarantees.`;
}

function clampScore(value: unknown) {
  return Math.round(clamp(Number(value) || 0, 0, 100));
}

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

function slugId(value: string) {
  return `${value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "project"}-${Date.now()}`;
}

