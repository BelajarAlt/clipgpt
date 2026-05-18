export type WordTiming = {
  word: string;
  start: number;
  end: number;
};

export type TranscriptSegment = {
  id: string;
  start: number;
  end: number;
  text: string;
  words: WordTiming[];
};

export type ClipScores = {
  viral: number;
  rpm_potential: number;
  retention: number;
  hook: number;
  brand_safety: number;
};

export type SubtitleConfig = {
  template_id: "bold_viral" | "minimal_clean" | "podcast_premium" | "neon_gaming";
  base_color: string;
  highlight_color: string;
  stroke: string;
  animation: "karaoke_pop" | "fade_highlight" | "scale_in" | "bounce";
};

export type ClipCandidate = {
  id: string;
  title: string;
  start_time: number;
  end_time: number;
  transcript: string;
  scores: ClipScores;
  ai_reason: string;
  crop: {
    x: number;
    y: number;
    zoom: number;
    mode: "center" | "speaker";
  };
  subtitle_config: SubtitleConfig;
};

export type AnalyzeRequest = {
  project_title: string;
  transcript: string;
  language: "auto" | "id" | "en";
  clip_duration: {
    min: number;
    max: number;
  };
  target_platforms: string[];
};

export type AnalyzeResponse = {
  project_id: string;
  provider: "gemini" | "heuristic";
  clips: ClipCandidate[];
  transcript_segments: TranscriptSegment[];
  warning?: string;
};

