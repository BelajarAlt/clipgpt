import type { TranscriptSegment, WordTiming } from "./types";

const TIMECODE = /(?:(\d{2}):)?(\d{2}):(\d{2})[,.](\d{3})/;

export function parseTranscript(input: string): TranscriptSegment[] {
  const trimmed = input.trim();
  if (!trimmed) return [];
  if (TIMECODE.test(trimmed)) {
    return parseTimedTranscript(trimmed);
  }
  return parsePlainTranscript(trimmed);
}

function parseTimedTranscript(input: string): TranscriptSegment[] {
  const blocks = input
    .replace(/^WEBVTT.*$/im, "")
    .split(/\n\s*\n/g)
    .map((block) => block.trim())
    .filter(Boolean);

  const segments: TranscriptSegment[] = [];
  for (const block of blocks) {
    const lines = block.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
    const timeLineIndex = lines.findIndex((line) => line.includes("-->"));
    if (timeLineIndex === -1) continue;

    const [startRaw, endRaw] = lines[timeLineIndex].split("-->").map((part) => part.trim().split(/\s+/)[0]);
    const text = lines.slice(timeLineIndex + 1).join(" ").replace(/<[^>]+>/g, "").trim();
    if (!text) continue;
    const start = parseTimecode(startRaw);
    const end = parseTimecode(endRaw);
    segments.push({
      id: `seg-${segments.length + 1}`,
      start,
      end,
      text,
      words: makeWordTimings(text, start, end)
    });
  }
  return segments;
}

function parsePlainTranscript(input: string): TranscriptSegment[] {
  const sentences = input
    .replace(/\s+/g, " ")
    .split(/(?<=[.!?])\s+/)
    .map((sentence) => sentence.trim())
    .filter(Boolean);

  const segments: TranscriptSegment[] = [];
  let cursor = 0;
  for (const sentence of sentences) {
    const wordCount = sentence.split(/\s+/).length;
    const duration = Math.max(4, Math.min(12, wordCount * 0.48));
    const start = cursor;
    const end = Number((cursor + duration).toFixed(2));
    segments.push({
      id: `seg-${segments.length + 1}`,
      start,
      end,
      text: sentence,
      words: makeWordTimings(sentence, start, end)
    });
    cursor = end;
  }
  return segments;
}

function parseTimecode(value: string): number {
  const match = value.match(TIMECODE);
  if (!match) return 0;
  const hours = Number(match[1] ?? 0);
  const minutes = Number(match[2]);
  const seconds = Number(match[3]);
  const millis = Number(match[4]);
  return Number((hours * 3600 + minutes * 60 + seconds + millis / 1000).toFixed(3));
}

export function makeWordTimings(text: string, start: number, end: number): WordTiming[] {
  const words = text.split(/\s+/).map((word) => word.replace(/[^\p{L}\p{N}'-]/gu, "")).filter(Boolean);
  const slice = (end - start) / Math.max(words.length, 1);
  return words.map((word, index) => ({
    word,
    start: Number((start + index * slice).toFixed(3)),
    end: Number((start + (index + 1) * slice).toFixed(3))
  }));
}

