# ClipForge AI Video Auto Clipper

Deployable MVP for an AI video auto-clipper. This version is intentionally built as a **Vercel-first Next.js app** so it can run online without a separate VPS.

## What Actually Works Now

- Upload a local creator-owned video in the browser.
- Paste or upload transcript files: `.srt`, `.vtt`, or `.txt`.
- Run `/api/analyze`.
- If `GEMINI_API_KEY` is configured, Gemini generates clip candidates.
- If Gemini is not configured or fails, the app still works with a deterministic heuristic fallback.
- Review clips with viral potential, RPM potential, retention, hook, and brand-safety scores.
- Preview the source video.
- Adjust vertical crop and subtitle scale.
- Export the selected clip in-browser with burned-in animated-style subtitles.
- Optionally save analyzed project metadata to Supabase.

Important limitation: browser export depends on browser `MediaRecorder` support. Chrome/Edge commonly export WebM; MP4 support is browser-dependent. True guaranteed MP4/H.264 rendering needs a separate render worker such as Google Cloud Run, Railway, Render, Modal, or a VPS running FFmpeg.

## Recommended Free/Low-Cost Architecture

Primary recommendation:

- **Vercel**: Next.js UI + serverless API routes.
- **Gemini API**: AI clip detection from transcript.
- **Supabase**: optional project metadata persistence.
- **Browser rendering**: free client-side rendering for MVP/proof of functionality.

Why not FFmpeg on Vercel:

- Long video processing and FFmpeg rendering are not a good fit for Vercel serverless limits.
- For production MP4 batch rendering, add a separate render service later.

Best next production upgrade:

- Keep Vercel for UI/API.
- Add Google Cloud Run or Railway worker for FFmpeg/Remotion rendering.
- Store source/rendered media in Supabase Storage, Cloudflare R2, or S3.

## Local Run

Run setup once:

```powershell
.\scripts\setup.ps1
```

Run the app:

```powershell
.\scripts\run-frontend.ps1
```

Open:

```text
http://127.0.0.1:3000
```

Health check:

```text
http://127.0.0.1:3000/api/health
```

## Environment Variables

Copy:

```powershell
Copy-Item frontend\.env.example frontend\.env.local
```

Fill these values:

```env
# Required for Gemini-backed AI analysis.
# Create this from Google AI Studio. Do not expose this as NEXT_PUBLIC_.
GEMINI_API_KEY=

# Optional. Defaults to gemini-2.5-flash.
GEMINI_MODEL=gemini-2.5-flash

# Optional Supabase persistence.
SUPABASE_URL=
SUPABASE_SERVICE_ROLE_KEY=

# Optional future browser auth/storage features.
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
```

Gemini Plus/Pro note:

- A Gemini consumer subscription is not automatically the same thing as Gemini API access.
- For this app, create an API key in **Google AI Studio**.
- Keep the key only in Vercel environment variables or local `.env.local`.
- Set budget/spend limits in Google AI Studio/Google Cloud before production use.

## Deploy To Vercel

Option A, easiest:

1. Push this repo to GitHub.
2. Import the repo in Vercel.
3. Set **Root Directory** to `frontend`.
4. Add environment variables from `frontend/.env.example`.
5. Deploy.

Option B, root deployment:

- The repo includes `vercel.json` with:
  - install command: `cd frontend && npm install`
  - build command: `cd frontend && npm run build`
  - output directory: `frontend/.next`

## Supabase Setup

Supabase is optional. The app works without it.

To enable project persistence:

1. Create a Supabase project.
2. Open SQL Editor.
3. Run [supabase/schema.sql](supabase/schema.sql).
4. Add these Vercel env vars:
   - `SUPABASE_URL`
   - `SUPABASE_SERVICE_ROLE_KEY`

Security note:

- `SUPABASE_SERVICE_ROLE_KEY` is server-only.
- Never expose it with `NEXT_PUBLIC_`.
- The current app writes from the server route `/api/analyze`.

## Workflow

1. Upload a video file.
2. Paste transcript or upload `.srt/.vtt/.txt`.
3. Click **Analyze transcript**.
4. Select a generated clip.
5. Adjust crop X, zoom, and subtitle scale.
6. Click **Export selected clip**.
7. Download the rendered clip.

## Files That Matter

- [frontend/app/page.tsx](frontend/app/page.tsx): main app UI, video preview, browser render/export.
- [frontend/app/api/analyze/route.ts](frontend/app/api/analyze/route.ts): Gemini/heuristic analysis route.
- [frontend/lib/analyzer.ts](frontend/lib/analyzer.ts): fallback scoring and Gemini response normalization.
- [frontend/lib/transcript.ts](frontend/lib/transcript.ts): SRT/VTT/plain transcript parser.
- [supabase/schema.sql](supabase/schema.sql): optional Supabase table.

## Verification

```powershell
npm --prefix frontend run build
```

Expected:

- `/` static app page.
- `/api/analyze` dynamic serverless route.
- `/api/health` dynamic serverless route.

