# Wavewell — Build Review

This file exists only to create a reviewable PR. All code is already deployed on `main`.

**Merge this PR to acknowledge the build.** Closing without merging is also fine.

## Links

- **GitHub Pages:** https://ben-gy.github.io/wavewell/ *(redirects to custom domain once DNS is set)*
- **Custom domain:** https://wavewell.benrichardson.dev *(live after DNS + cert below)*

## What it is

Wavewell turns an audio file (podcast clip, voice memo, song) into a shareable **waveform video** —
an audiogram — entirely in the browser. Audio is decoded, analysed (first-party FFT), rendered to an
`OffscreenCanvas` per frame and encoded to H.264 + AAC MP4 with **WebCodecs** via mediabunny. Nothing
is uploaded. No account, no watermark.

## Verified in a local production dry-run

- Sample audio loads through the real upload path; a full render produces a valid **404 KB, 720×1280,
  3.88 s MP4 with audio**, and sampled output frames show the animated waveform + caption (not black).
- `[hidden]` guard holds: drawer/modal/overlay are `display:none` on load; the event-log drawer closes
  via its `×` and Escape at a 375 px viewport; taps land on real content.
- How-it-works, Privacy (Trust Surface with the Cloudflare + feedback disclosures) and About modals
  open/close; glossary tooltips work; no console errors.
- PWA manifest resolves with a `maskable` icon; `apple-touch-icon.png` is a 200 opaque PNG.
- 23 unit tests pass (FFT, spectrum, envelope, smoothing, palettes, dimensions).

**No real-device sensor check applies** — this tool's input is a file, not a live sensor.

## DNS setup

Add in Cloudflare (`benrichardson.dev` zone):

| Type | Name | Target | Proxy |
|------|------|--------|-------|
| CNAME | `wavewell` | `ben-gy.github.io` | DNS only (grey cloud) |

Then trigger cert issuance:
```bash
gh api repos/ben-gy/wavewell/pages -X PUT -f cname=""
sleep 3
gh api repos/ben-gy/wavewell/pages -X PUT -f cname="wavewell.benrichardson.dev"
```
