# Podium

A single-user presentation studio built with Next.js App Router, TypeScript, Vercel AI SDK, OpenAI and optional Laminar tracing. Tested with Node 24 on Linux.

## Run locally

```sh
npm ci
cp .env.example .env.local
npm run dev
```

Fill in OPENAI_API_KEY in .env.local, then restart Next.js. OPENAI_MODEL defaults to gpt-4.1-mini and must support structured outputs. Voice transcription uses whisper-1. Keep secrets out of browser code and Git. Without a key the slide editor, PDF export, presentation mode and rehearsal timer still work.

## Try it

- Click slide text to edit. Design cycles through three wave illustrations and a plain layout. The new file icon starts a blank deck. One active deck is autosaved to this browser. Undo history lasts until reload.
- Attach one text-based PDF, Markdown or TXT file with the paperclip. Extraction runs in the browser and rejects files over 10 MB or 60,000 characters. Scans require OCR elsewhere.
- Choose Learn for explanations and quizzes. Choose Create for a replacement deck with speaker notes. Inspect the expandable slide summaries before applying. Changing modes resets chat history and keeps the source.
- Rehearse starts a timer. Record optionally uses your microphone. Finish submits recorded audio to OpenAI through the server (20 MB limit). Escape discards an unfinished recording. Words per minute and filler counts are estimates from the transcript. Ask for a review or mock Q&A in Rehearse.
- Present uses the current slide. Navigate with the arrows or space and exit with Escape. Export opens print preview. Choose Save as PDF and keep the CSS page size.

## Boundaries

The browser sends the deck with notes, attached text and up to eight messages on each assistant request. Rehearse adds the current report with a transcript excerpt. The chat, attachment and report live in memory.

## Agent structure

The assistant route validates requests and calls `src/agent/run.ts` once per turn. The runner owns model selection, timeouts, retries and output limits.

- `instructions.ts` combines the shared system prompt with Learn, Create or Rehearse instructions.
- `context.ts` puts the current slide number, deck, source text and rehearsal report before the chat history. Attachments are passed directly without retrieval.
- `schemas.ts` validates requests and structured responses.
- `contracts.ts` shares modes and chat types with the UI without importing the model SDK.

Zod checks input and typed output. Learn and Rehearse only return text. Create returns a proposal that cannot write directly to user state. A changed deck invalidates a pending proposal. Source text is treated as untrusted context. Review claims and citations before presenting.

Keep the Cloud preview private. API routes use a shared 15 requests/minute process budget and request size checks. Add authentication, per-user quotas and durable storage before a public deployment.

## Checks and evaluation

```sh
npm run lint
npm test
npm run build
npm run start -- -p 3100
# In a second shell
npm run smoke
```

The tests use mocked OpenAI responses. The browser smoke script uses Chromium at CHROMIUM_PATH or /usr/bin/chromium and TEST_URL or http://localhost:3100. It exports and reattaches a PDF, checks autosave and undo, and exercises presentation, rehearsal and mobile controls.

To enable server spans add LMNR_PROJECT_API_KEY to .env.local and restart. The manual mode spans omit input and output. Run npm run eval with both keys for a paid live evaluation. This sends synthetic cases and results to Laminar. The starter suite checks role boundaries, deck size, title changes and question counts. It does not grade factual accuracy or speaking quality.
