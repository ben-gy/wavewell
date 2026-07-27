# Tool Plan: Wavewell

## Overview
- **Name:** Wavewell
- **Repo name:** wavewell
- **Tagline:** Turn a podcast clip, voice memo or song into a shareable waveform video — right in your browser.

## Problem It Solves
A podcaster, musician or creator has a great 30-second audio moment — a punchy quote, a hook, a
voice memo — and wants to post it to Instagram, TikTok, X or LinkedIn. Those platforms won't play a
bare audio file; you need a *video*. The usual answer (Headliner, Wavve, Audiogram.com) means
uploading your unreleased audio to someone else's server, hitting a monthly render cap, and often a
watermark on the free tier. Wavewell does the whole render on-device: pick audio, choose a look, get
an MP4. The audio never leaves the tab.

## Why This Must Be Client-Side
- **Privacy:** unreleased episodes, private voice memos and licensed music never touch a server.
- **Cost-avoidance:** the incumbent tools gate renders behind subscriptions; this is free and unlimited.
- **No-account friction:** no signup, no watermark, no export queue.
- **Large-file handling:** a full audio file is decoded and rendered locally; nothing is uploaded or streamed.

## Browser APIs / Libraries Used
| API / Library | What it does for us | Fallback if unsupported |
|---------------|----------------------|-------------------------|
| WebCodecs (VideoEncoder, via mediabunny CanvasSource) | Encode canvas frames to H.264 on-device | `getFirstEncodableVideoCodec(['avc'])` gate → "use Chrome/Edge/Safari" notice |
| mediabunny (Output + Mp4OutputFormat + BufferTarget) | Mux H.264 video + AAC audio into an MP4 | N/A — hard requirement |
| mediabunny AudioBufferSource (+ @mediabunny/aac-encoder) | Re-encode decoded audio to AAC uniformly across input formats | Native WebCodecs AAC on Chromium/Safari; WASM encoder registered as fallback |
| Web Audio API (OfflineAudioContext.decodeAudioData) | Decode any input audio (mp3/m4a/wav/ogg/flac) → AudioBuffer | Hard requirement (all evergreen browsers) |
| OffscreenCanvas + Canvas 2D | Render each video frame (waveform + background + caption + progress) | Falls back to a regular canvas if OffscreenCanvas absent |
| Web Workers | Whole decode→analyse→render→encode pipeline off the main thread | N/A — required for a responsive UI |
| First-party DSP | RMS/peak envelope extraction + smoothed bar/line/mirror waveform generators — no runtime library | N/A |
| File System Access API | showSaveFilePicker for the MP4 | anchor `download` fallback |
| Web Share API (level 2, files) | Share the MP4 to native share sheet (mobile) | Hidden when unsupported |
| localStorage | Style preset + last-used settings only | In-memory defaults |
| Service Worker (vite-plugin-pwa) | Installable PWA, offline app shell | Works online without it |

## Workflow (input → process → output)
1. User drops / picks an audio file (or clicks **Try a sample**).
2. Tool decodes it, extracts a per-frame amplitude envelope, and lets the user choose a **style**
   (waveform shape: bars / line / mirrored bars; palette; aspect ratio 1:1, 9:16, 16:9; optional
   caption text; optional background image), with a **live canvas preview** scrubbing with playback.
3. User hits **Render video**; a worker draws every frame to an OffscreenCanvas, encodes H.264 +
   AAC via mediabunny, and hands back an MP4 the user downloads / shares.

## Non-Goals
- No multi-track mixing or audio editing (that's clipwell's job — we link to it).
- No cloud sync, no account, ever.
- No animated GIF output (gifsmith covers that); video only.
- v1 renders the whole clip; no in-app trimming beyond an optional start/length (kept simple).

## Target Audience
An indie podcaster at their kitchen table on a laptop, episode not yet public, wanting a 45-second
teaser for Instagram Stories tonight — privacy-conscious, non-technical, allergic to another
subscription. Also musicians teasing an unreleased track and creators clipping a good quote.

## Style Direction
**Tone:** friendly, creative, confident — a studio tool that feels fun, not a form.
**Colour palette:** dark "studio" canvas (near-black graphite) with a warm signal accent (amber→magenta),
because the product's whole point is a vivid, expressive waveform on screen; dark chrome makes the
coloured waveform pop the way it will on a phone.
**UI density:** balanced — a big preview stage, a compact style rail.
**Dark/light theme:** dark (creative / audio-visual audience — matches the register in the style table).
**Reference tools for feel:** Headliner's editor stage, CleanShot's calm dark chrome.

## Technical Architecture
- **Stack:** Vanilla TypeScript + Vite (no React — single preview stage + a settings rail, no deep tree).
- **Key libraries:** mediabunny, @mediabunny/aac-encoder.
- **Worker strategy:** single dedicated worker for the full render (decode is done on the main thread
  via `AudioContext.decodeAudioData` — a worker has no `AudioContext` — then the AudioBuffer's channel
  data + settings are transferred to the worker, which owns the OffscreenCanvas render + mediabunny
  encode and streams `postMessage` progress; no rAF in the worker → avoids the hidden-tab hang).
- **Storage:** localStorage for style preset + settings only. No user audio persisted.

## Privacy & Trust Model
**Protected**
- The audio file, the rendered frames, the caption and any background image — everything is decoded,
  drawn and encoded in the tab. None of it is uploaded, streamed or sent anywhere.

**Not protected**
- The initial page load and static assets are served by GitHub Pages (its CDN sees your IP + the
  request for the page, like any website). A cookie-less Cloudflare Web Analytics beacon records an
  anonymous page view. Neither ever receives your audio or video.

**Trust surface**
- The static site bundle (hash-pinned by the GitHub Pages deploy) and the TLS chain to GitHub Pages.
- A Cloudflare Web Analytics beacon records anonymous page views — no cookies, no fingerprinting, no
  cross-site tracking; your files are never sent to it.
- Feedback you choose to send goes to feedback.benrichardson.dev; nothing is sent unless you open the
  form and press Send; your files and audio never are.

## UX Required Surfaces
- Drop zone / tap-to-pick / paste, with a "Try a sample" pill.
- Live canvas preview stage with play/pause + scrub.
- Determinate render progress with frame count + throughput.
- Event log drawer (Dropwell pattern) with in-drawer × and Escape close.
- How-It-Works modal (illustrated steps).
- Privacy (threat model) modal — header button labelled "Privacy".
- About modal with benrichardson.dev + lab.benrichardson.dev attribution + source link.
- Output: download (File System Access + anchor fallback) + Web Share + copy? (video → share/download).
- Keyboard shortcuts: Escape (close), Space (play/pause preview), Enter (render).
- Sticky footer with the mandated attribution + directory backlink.
