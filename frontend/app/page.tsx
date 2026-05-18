"use client";

import { AlertTriangle, ArrowDownToLine, Captions, CheckCircle2, Film, Gauge, Loader2, Scissors, Upload, Wand2 } from "lucide-react";
import { ChangeEvent, useMemo, useRef, useState } from "react";
import type { AnalyzeResponse, ClipCandidate, TranscriptSegment } from "@/lib/types";
import { parseTranscript } from "@/lib/transcript";

const SAMPLE_TRANSCRIPT = `00:00:00,000 --> 00:00:07,200
This is the mistake that stops most creators from making money with AI automation.

00:00:07,200 --> 00:00:16,800
They edit random clips instead of finding a strong hook, a complete idea, and a clear payoff.

00:00:16,800 --> 00:00:27,600
The secret is ranking every moment by retention, business intent, and brand safety before rendering.

00:00:27,600 --> 00:00:39,400
If the clip talks about SaaS, finance, productivity, or career growth, the RPM potential is usually stronger.

00:00:39,400 --> 00:00:51,100
But you still need original commentary, clean subtitles, and speaker framing so the upload feels transformative.

00:00:51,100 --> 00:01:03,000
That is why the workflow should auto-select the best clips, then let the editor fix only what matters.`;

export default function Home() {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [projectTitle, setProjectTitle] = useState("Creator Podcast Clip Pack");
  const [videoUrl, setVideoUrl] = useState<string>("");
  const [videoName, setVideoName] = useState("No video selected");
  const [transcript, setTranscript] = useState(SAMPLE_TRANSCRIPT);
  const [segments, setSegments] = useState<TranscriptSegment[]>(parseTranscript(SAMPLE_TRANSCRIPT));
  const [clips, setClips] = useState<ClipCandidate[]>([]);
  const [selectedClipId, setSelectedClipId] = useState("");
  const [status, setStatus] = useState("Upload your own video and transcript, then run AI analysis.");
  const [provider, setProvider] = useState<AnalyzeResponse["provider"] | "none">("none");
  const [busy, setBusy] = useState(false);
  const [rendering, setRendering] = useState(false);
  const [exportUrl, setExportUrl] = useState("");
  const [subtitleScale, setSubtitleScale] = useState(1);
  const [cropX, setCropX] = useState(0.5);
  const [zoom, setZoom] = useState(1.15);

  const selectedClip = useMemo(() => clips.find((clip) => clip.id === selectedClipId) ?? clips[0], [clips, selectedClipId]);
  const activeSegments = useMemo(() => {
    if (!selectedClip) return [];
    return segments.filter((segment) => segment.end >= selectedClip.start_time && segment.start <= selectedClip.end_time);
  }, [segments, selectedClip]);

  function handleVideo(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    if (videoUrl) URL.revokeObjectURL(videoUrl);
    setVideoUrl(URL.createObjectURL(file));
    setVideoName(file.name);
    setExportUrl("");
  }

  async function handleTranscriptFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setTranscript(text);
    setSegments(parseTranscript(text));
  }

  function updateTranscript(value: string) {
    setTranscript(value);
    setSegments(parseTranscript(value));
  }

  async function analyze() {
    setBusy(true);
    setExportUrl("");
    setStatus("Analyzing transcript with server API...");
    try {
      const response = await fetch("/api/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          project_title: projectTitle,
          transcript,
          language: "auto",
          clip_duration: { min: 20, max: 60 },
          target_platforms: ["youtube_shorts", "tiktok", "instagram_reels"]
        })
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error ?? "Analysis failed");
      const result = payload as AnalyzeResponse;
      setProvider(result.provider);
      setSegments(result.transcript_segments);
      setClips(result.clips);
      setSelectedClipId(result.clips[0]?.id ?? "");
      setStatus(result.warning ?? `Generated ${result.clips.length} clips using ${result.provider}.`);
      if (result.clips[0]) {
        setCropX(result.clips[0].crop.x);
        setZoom(result.clips[0].crop.zoom);
      }
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Analysis failed");
    } finally {
      setBusy(false);
    }
  }

  function selectClip(clip: ClipCandidate) {
    setSelectedClipId(clip.id);
    setCropX(clip.crop.x);
    setZoom(clip.crop.zoom);
    setExportUrl("");
    if (videoRef.current) {
      videoRef.current.currentTime = clip.start_time;
    }
  }

  async function exportSelectedClip() {
    if (!selectedClip || !videoRef.current || !canvasRef.current) {
      setStatus("Select a clip and upload a video first.");
      return;
    }

    setRendering(true);
    setExportUrl("");
    setStatus("Rendering selected clip in browser. Keep this tab open.");

    const video = videoRef.current;
    const canvas = canvasRef.current;
    const context = canvas.getContext("2d");
    if (!context) return;

    canvas.width = 1080;
    canvas.height = 1920;
    video.currentTime = selectedClip.start_time;
    video.muted = false;
    await waitForSeek(video);

    const canvasStream = canvas.captureStream(30);
    const sourceStream = "captureStream" in video ? (video as HTMLVideoElement & { captureStream: () => MediaStream }).captureStream() : null;
    sourceStream?.getAudioTracks().forEach((track) => canvasStream.addTrack(track));
    const mimeType = pickMimeType();
    const recorder = new MediaRecorder(canvasStream, mimeType ? { mimeType } : undefined);
    const chunks: BlobPart[] = [];
    recorder.ondataavailable = (event) => {
      if (event.data.size > 0) chunks.push(event.data);
    };

    const done = new Promise<Blob>((resolve) => {
      recorder.onstop = () => resolve(new Blob(chunks, { type: recorder.mimeType || "video/webm" }));
    });

    recorder.start(250);
    await video.play();

    const draw = () => {
      drawFrame(context, video, selectedClip, activeSegments, subtitleScale, cropX, zoom);
      if (video.currentTime < selectedClip.end_time && !video.ended) {
        requestAnimationFrame(draw);
      } else {
        video.pause();
        recorder.stop();
      }
    };
    draw();

    const blob = await done;
    const url = URL.createObjectURL(blob);
    setExportUrl(url);
    setStatus(`Export ready as ${blob.type.includes("mp4") ? "MP4" : "WebM"}. Browser support determines final container.`);
    setRendering(false);
  }

  return (
    <main className="appShell">
      <aside className="sidebar">
        <div className="brand">
          <div className="brandIcon"><Scissors size={22} /></div>
          <div>
            <strong>ClipForge AI</strong>
            <span>Vercel + Gemini MVP</span>
          </div>
        </div>
        <nav>
          <a className="active"><Upload size={18} /> Ingest</a>
          <a><Wand2 size={18} /> AI scoring</a>
          <a><Captions size={18} /> Subtitle render</a>
          <a><ArrowDownToLine size={18} /> Browser export</a>
        </nav>
        <div className={`provider ${provider}`}>
          <span>Analysis engine</span>
          <strong>{provider === "none" ? "Not run yet" : provider === "gemini" ? "Gemini API" : "Heuristic fallback"}</strong>
        </div>
      </aside>

      <section className="workspace">
        <header className="hero">
          <div>
            <p>Creator-owned video to short clips</p>
            <h1>AI Video Auto Clipper</h1>
          </div>
          <button className="primary" onClick={analyze} disabled={busy || !transcript.trim()}>
            {busy ? <Loader2 className="spin" size={18} /> : <Wand2 size={18} />}
            {busy ? "Analyzing" : "Analyze transcript"}
          </button>
        </header>

        <section className="status">
          {provider === "gemini" ? <CheckCircle2 size={18} /> : <AlertTriangle size={18} />}
          <span>{status}</span>
        </section>

        <section className="setupGrid">
          <div className="panel">
            <div className="panelTitle">
              <Film size={19} />
              <div>
                <h2>1. Source video</h2>
                <p>Video stays in the browser for free Vercel deployment.</p>
              </div>
            </div>
            <label className="field">
              Project title
              <input value={projectTitle} onChange={(event) => setProjectTitle(event.target.value)} />
            </label>
            <label className="uploadBox">
              <input type="file" accept="video/mp4,video/webm,video/quicktime,.mkv" onChange={handleVideo} />
              <Upload size={22} />
              <strong>{videoName}</strong>
              <span>Choose MP4, MOV, WebM, or MKV from your device.</span>
            </label>
          </div>

          <div className="panel transcriptPanel">
            <div className="panelTitle">
              <Captions size={19} />
              <div>
                <h2>2. Transcript / SRT / VTT</h2>
                <p>Use YouTube Studio transcript export, Descript, Whisper, or manual text.</p>
              </div>
            </div>
            <label className="miniUpload">
              Upload transcript file
              <input type="file" accept=".srt,.vtt,.txt" onChange={handleTranscriptFile} />
            </label>
            <textarea value={transcript} onChange={(event) => updateTranscript(event.target.value)} />
          </div>
        </section>

        <section className="mainGrid">
          <div className="clipList">
            <div className="sectionHeader">
              <h2>3. AI clip candidates</h2>
              <span>{clips.length || 0} clips</span>
            </div>
            {clips.length === 0 ? (
              <div className="emptyState">Run analysis to generate clip candidates with viral/RPM potential scoring.</div>
            ) : (
              clips.map((clip) => (
                <button key={clip.id} className={selectedClip?.id === clip.id ? "clipCard selected" : "clipCard"} onClick={() => selectClip(clip)}>
                  <div className="clipTopline">
                    <strong>{clip.title}</strong>
                    <span>{Math.round(clip.end_time - clip.start_time)}s</span>
                  </div>
                  <p>{clip.transcript}</p>
                  <div className="scoreRow">
                    <Score label="Viral" value={clip.scores.viral} />
                    <Score label="RPM potential" value={clip.scores.rpm_potential} />
                    <Score label="Safety" value={clip.scores.brand_safety} />
                  </div>
                </button>
              ))
            )}
          </div>

          <div className="editor">
            <div className="previewPanel">
              {videoUrl ? (
                <video ref={videoRef} src={videoUrl} controls playsInline />
              ) : (
                <div className="videoPlaceholder">Upload a video to preview and export clips.</div>
              )}
              <canvas ref={canvasRef} className="renderCanvas" />
            </div>

            <div className="panel">
              <div className="sectionHeader">
                <h2>4. Edit and export</h2>
                <span>{selectedClip ? `${selectedClip.start_time}s - ${selectedClip.end_time}s` : "No clip selected"}</span>
              </div>
              {selectedClip ? (
                <>
                  <p className="reason">{selectedClip.ai_reason}</p>
                  <div className="controlGrid">
                    <label className="field">
                      Crop X
                      <input type="range" min="0" max="1" step="0.01" value={cropX} onChange={(event) => setCropX(Number(event.target.value))} />
                    </label>
                    <label className="field">
                      Zoom
                      <input type="range" min="1" max="2.2" step="0.01" value={zoom} onChange={(event) => setZoom(Number(event.target.value))} />
                    </label>
                    <label className="field">
                      Subtitle scale
                      <input type="range" min="0.75" max="1.35" step="0.01" value={subtitleScale} onChange={(event) => setSubtitleScale(Number(event.target.value))} />
                    </label>
                  </div>
                  <button className="primary wide" onClick={exportSelectedClip} disabled={rendering || !videoUrl}>
                    {rendering ? <Loader2 className="spin" size={18} /> : <ArrowDownToLine size={18} />}
                    {rendering ? "Rendering" : "Export selected clip"}
                  </button>
                  {exportUrl && (
                    <a className="downloadLink" href={exportUrl} download={`${projectTitle.replace(/[^a-z0-9]+/gi, "-")}_${selectedClip.id}.webm`}>
                      Download rendered clip
                    </a>
                  )}
                </>
              ) : (
                <div className="emptyState">Select a generated clip to edit crop, subtitle scale, and export.</div>
              )}
            </div>
          </div>
        </section>
      </section>
    </main>
  );
}

function Score({ label, value }: { label: string; value: number }) {
  return (
    <span className="score">
      <b>{value}</b>
      {label}
    </span>
  );
}

function drawFrame(
  context: CanvasRenderingContext2D,
  video: HTMLVideoElement,
  clip: ClipCandidate,
  segments: TranscriptSegment[],
  subtitleScale: number,
  cropX: number,
  zoom: number
) {
  const canvas = context.canvas;
  context.fillStyle = "#050816";
  context.fillRect(0, 0, canvas.width, canvas.height);

  const sourceAspect = video.videoWidth / video.videoHeight;
  const targetAspect = canvas.width / canvas.height;
  let sourceWidth = video.videoWidth;
  let sourceHeight = video.videoHeight;
  if (sourceAspect > targetAspect) {
    sourceWidth = video.videoHeight * targetAspect / zoom;
  } else {
    sourceHeight = video.videoWidth / targetAspect / zoom;
  }
  const sx = Math.max(0, Math.min(video.videoWidth - sourceWidth, (video.videoWidth - sourceWidth) * cropX));
  const sy = Math.max(0, Math.min(video.videoHeight - sourceHeight, (video.videoHeight - sourceHeight) * 0.48));
  context.drawImage(video, sx, sy, sourceWidth, sourceHeight, 0, 0, canvas.width, canvas.height);

  const active = segments.find((segment) => video.currentTime >= segment.start && video.currentTime <= segment.end);
  const text = active?.text || clip.transcript.split(".")[0] || clip.title;
  drawSubtitle(context, text, subtitleScale, clip.subtitle_config.highlight_color);
}

function drawSubtitle(context: CanvasRenderingContext2D, text: string, scale: number, highlight: string) {
  const words = text.split(/\s+/).slice(0, 12);
  const lines = chunk(words, 4).map((line) => line.join(" "));
  const fontSize = Math.round(58 * scale);
  context.textAlign = "center";
  context.lineJoin = "round";
  context.font = `900 ${fontSize}px Arial`;
  lines.forEach((line, index) => {
    const y = 1430 + index * fontSize * 1.25;
    context.strokeStyle = "#050505";
    context.lineWidth = 14;
    context.strokeText(line.toUpperCase(), 540, y);
    context.fillStyle = index === 0 ? highlight : "#FFFFFF";
    context.fillText(line.toUpperCase(), 540, y);
  });
}

function chunk<T>(items: T[], size: number) {
  const groups: T[][] = [];
  for (let i = 0; i < items.length; i += size) groups.push(items.slice(i, i + size));
  return groups;
}

function waitForSeek(video: HTMLVideoElement) {
  return new Promise<void>((resolve) => {
    const done = () => {
      video.removeEventListener("seeked", done);
      resolve();
    };
    video.addEventListener("seeked", done);
  });
}

function pickMimeType() {
  const candidates = ["video/mp4;codecs=h264,aac", "video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm"];
  return candidates.find((candidate) => MediaRecorder.isTypeSupported(candidate)) ?? "";
}

