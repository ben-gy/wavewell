# wavewell

**Turn a podcast clip, voice memo or song into a shareable waveform video — right in your browser.**

Live: https://wavewell.benrichardson.dev

---

## what it is

Wavewell is an **audiogram maker**: give it an audio file and it renders a shareable video with an
animated waveform, a caption and an optional background — the kind of clip podcasters and musicians
post to Instagram Stories, TikTok, X, LinkedIn or YouTube. Social platforms won't play a bare audio
file; they need a *video*, and that's what Wavewell produces.

The usual tools for this (Headliner, Wavve, Audiogram) make you upload your audio to their servers,
cap how many videos you can render, and often stamp a watermark on the free tier. Wavewell does the
entire render **on your device**. Your audio is decoded, analysed, drawn and encoded inside the
browser tab and never uploaded anywhere. No account, no watermark, no limit.

It's for the indie podcaster clipping a teaser the night before an episode drops, the musician
sharing a hook from an unreleased track, and anyone who wants a good-looking audiogram without
handing their audio to a SaaS.

## how it works

1. **Decode.** The audio file is read with the Web Audio API (`decodeAudioData`) into raw samples —
   in memory, on your device.
2. **Analyse.** A first-party FFT produces a log-spaced magnitude spectrum per frame for the dancing
   *bars* / *mirror* styles; a peak-envelope of the whole clip drives the sweeping *waveform* style.
3. **Render + encode.** A dedicated Web Worker paints each frame to an `OffscreenCanvas` and encodes
   it to H.264 with **WebCodecs**, via [mediabunny](https://mediabunny.dev)'s `CanvasSource`. The
   original audio is re-encoded to AAC (`AudioSampleSource`, planar `f32`) and both tracks are muxed
   into an MP4 in memory.
4. **Save.** The finished MP4 is offered for download (File System Access API, with an anchor-download
   fallback), the native share sheet, or clipboard — only when you ask.

Nothing leaves the tab at any step. The only network activity is loading the page itself.

## browser APIs used

- **WebCodecs** (`VideoEncoder` via mediabunny `CanvasSource`) — encodes canvas frames to H.264 on-device.
- **mediabunny** (`Output` + `Mp4OutputFormat` + `BufferTarget`) — muxes the H.264 + AAC MP4.
- **mediabunny `AudioSampleSource`** (+ `@mediabunny/aac-encoder`) — re-encodes audio to AAC uniformly across input formats.
- **Web Audio API** (`AudioContext.decodeAudioData`, `AudioBufferSourceNode`) — decodes any input format and drives the live preview.
- **OffscreenCanvas + Canvas 2D** — off-main-thread frame rendering.
- **Web Workers** — the decode-analyse-render-encode pipeline runs off the main thread.
- **First-party DSP** — radix-2 FFT, Hann windowing, log-spaced spectrum banding, peak-envelope extraction and attack/release smoothing. No runtime DSP library.
- **File System Access API** / **Web Share API (level 2, files)** — deliver the MP4.
- **Service Worker** (vite-plugin-pwa) — installable PWA, offline app shell.

## security / privacy model

**Protected**
- Your audio file, the decoded samples, the caption and any background image — all decoded, analysed,
  drawn and encoded on your device.
- The finished MP4 is created in the tab and only saved or shared when *you* click Download or Share.
- No account, no tracking cookies, no third-party fonts, no upload.

**Not protected**
- Loading the page is a normal web request: GitHub Pages' CDN sees your IP and that you fetched the
  app, like any website. It never receives your audio or video.
- Anyone you choose to send the finished video to, of course, receives it.

**Trust model**
- The static site bundle, hash-pinned by the GitHub Pages deploy, and the TLS chain to GitHub Pages.
- A Cloudflare Web Analytics beacon records anonymous page views — no cookies, no fingerprinting, no
  cross-site tracking; your files and audio are never sent to it.
- Feedback you choose to send is sent to feedback.benrichardson.dev; nothing is sent unless you open
  the feedback form and press Send.

## stack

- Vite 6 + vanilla TypeScript
- mediabunny + @mediabunny/aac-encoder (WebCodecs mux/encode)
- Vitest for unit tests (the FFT, spectrum, envelope and smoothing DSP)
- GitHub Pages for hosting, deployed via GitHub Actions

No runtime dependencies beyond mediabunny. No cookies, no fingerprinting, no third-party fonts.
Anonymous, cookie-less page-view counts via Cloudflare Web Analytics — no personal data, no
cross-site tracking.

## browser support

Rendering needs WebCodecs H.264 encoding — available in recent **Chrome, Edge and Safari**. If a
browser can't encode H.264, Wavewell says so up front rather than failing silently. The live preview
and all controls work everywhere.

## local development

```bash
npm install
npm run dev      # vite dev server on :5173
npm test         # run vitest suite
npm run build    # produce dist/ for deploy
npm run preview  # serve dist/ locally
```

## deploying

A push to `main` triggers `.github/workflows/deploy.yml`, which runs tests, builds, and deploys
`dist/` to GitHub Pages. The custom domain is set via `public/CNAME` — point a `CNAME` DNS record for
`wavewell.benrichardson.dev` at `ben-gy.github.io`.

## license

[GNU Affero General Public License v3.0 or later](./LICENSE), with an attribution
requirement added under section 7(b) — see [ADDITIONAL-TERMS.md](./ADDITIONAL-TERMS.md).

In short: you may run, modify, redistribute and even sell this, but if you distribute it — or run a
modified version where other people can reach it — you have to publish your source under the same
licence and keep the attribution. A separate commercial licence without those obligations is
available on request: <hi@ben.gy>.

Third-party components keep their own licences — see [THIRD-PARTY-NOTICES.md](./THIRD-PARTY-NOTICES.md).
