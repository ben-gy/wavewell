// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Ben Richardson <hi@ben.gy>
// Additional permissions under AGPL-3.0 section 7 — see ADDITIONAL-TERMS.md.

import {
  AudioSample,
  AudioSampleSource,
  BufferTarget,
  CanvasSource,
  getFirstEncodableAudioCodec,
  getFirstEncodableVideoCodec,
  Mp4OutputFormat,
  Output,
} from 'mediabunny';
import { drawFrame } from './render.ts';
import { dimensionsFor, resolvePalette } from './theme.ts';
import type { RenderRequest, WorkerOut } from './types.ts';
import {
  computePeakEnvelope,
  computeSpectrumBars,
  mixToMono,
  smoothBars,
} from './waveform.ts';

let cancelled = false;

function post(msg: WorkerOut, transfer?: Transferable[]): void {
  (self as unknown as Worker).postMessage(msg, transfer ?? []);
}

// Best-effort registration of the WASM AAC encoder so audio also works on browsers
// without a native AAC encoder. Harmless where native encode exists.
async function tryRegisterAac(): Promise<void> {
  try {
    const mod = await import('@mediabunny/aac-encoder');
    mod.registerAacEncoder();
  } catch {
    /* native encoder or unavailable — carry on */
  }
}

self.onmessage = async (e: MessageEvent) => {
  const data = e.data;
  if (data?.type === 'cancel') {
    cancelled = true;
    return;
  }
  if (data?.type !== 'render') return;
  try {
    await render(data.request as RenderRequest);
  } catch (err) {
    if (cancelled) {
      post({ type: 'error', code: 'cancelled', message: 'Render cancelled.' });
    } else {
      post({
        type: 'error',
        code: 'failed',
        message: err instanceof Error ? err.message : 'Rendering failed.',
      });
    }
  }
};

const BITS_PER_PIXEL = 0.09;

async function render(req: RenderRequest): Promise<void> {
  cancelled = false;
  const { channels, sampleRate, durationSec, settings } = req;
  const { width, height } = dimensionsFor(settings.aspect);
  const palette = resolvePalette(settings.palette);
  const mono = mixToMono(channels);

  const codec = await getFirstEncodableVideoCodec(['avc'], { width, height });
  if (!codec) {
    post({
      type: 'error',
      code: 'no-avc',
      message: 'This browser can’t encode H.264 video. Try Chrome, Edge or Safari.',
    });
    return;
  }

  let background: ImageBitmap | null = null;
  if (req.backgroundImage) {
    try {
      background = await createImageBitmap(req.backgroundImage);
    } catch {
      post({ type: 'log', level: 'warn', message: 'Background image could not be decoded — ignoring it.' });
    }
  }

  const canvas = new OffscreenCanvas(width, height);
  const ctx = canvas.getContext('2d', { alpha: false });
  if (!ctx) throw new Error('Could not create a drawing context.');

  const bitrate = Math.round(
    Math.min(Math.max(width * height * settings.fps * BITS_PER_PIXEL, 1_500_000), 12_000_000),
  );
  const output = new Output({ format: new Mp4OutputFormat(), target: new BufferTarget() });
  const videoSource = new CanvasSource(canvas, {
    codec,
    bitrate,
    keyFrameInterval: 2,
  });
  output.addVideoTrack(videoSource);

  // ── audio ──────────────────────────────────────────────────────────────
  await tryRegisterAac();
  const outChannels =
    channels.length >= 2 ? [channels[0], channels[1]] : [channels[0] ?? new Float32Array(0)];
  const numChannels = outChannels.length;
  const audioCodec = await getFirstEncodableAudioCodec(['aac'], {
    numberOfChannels: numChannels,
    sampleRate,
    bitrate: 160_000,
  });
  let audioSource: AudioSampleSource | null = null;
  if (audioCodec && outChannels[0].length > 0) {
    audioSource = new AudioSampleSource({ codec: audioCodec, bitrate: 160_000 });
    output.addAudioTrack(audioSource);
  } else if (!audioCodec) {
    post({ type: 'log', level: 'warn', message: 'No AAC encoder available — exporting silent video.' });
  }

  await output.start();

  // ── frame loop ─────────────────────────────────────────────────────────
  const innerW = width * 0.84;
  const fps = settings.fps;
  const frameDur = 1 / fps;
  const totalFrames = Math.max(1, Math.ceil(durationSec * fps));
  const fftSize = 2048;

  const envelope =
    settings.style === 'wave'
      ? computePeakEnvelope(mono, Math.max(24, Math.floor(innerW / 3)), settings.sensitivity)
      : null;

  let smoothed: Float32Array = new Float32Array(settings.barCount);
  post({ type: 'log', level: 'info', message: `Rendering ${totalFrames} frames at ${width}×${height}.` });

  for (let f = 0; f < totalFrames; f++) {
    if (cancelled) throw new Error('cancelled');
    const t = f / fps;
    const progress = durationSec > 0 ? Math.min(1, t / durationSec) : 0;

    let bars: Float32Array | null = null;
    if (settings.style !== 'wave') {
      const raw = computeSpectrumBars(
        mono,
        sampleRate,
        Math.floor(t * sampleRate),
        fftSize,
        settings.barCount,
        settings.sensitivity,
      );
      smoothed = smoothBars(smoothed, raw, 0.6, 0.12);
      bars = smoothed;
    }

    drawFrame(ctx, {
      width,
      height,
      palette,
      style: settings.style,
      bars,
      envelope,
      progress,
      caption: settings.caption,
      showProgressBar: settings.showProgressBar,
      background,
    });

    await videoSource.add(t, frameDur);
    if (f % 4 === 0 || f === totalFrames - 1) {
      post({ type: 'progress', stage: 'render', ratio: (f + 1) / totalFrames, note: `frame ${f + 1}/${totalFrames}` });
    }
  }
  videoSource.close();

  // ── audio samples (planar f32, ~1s chunks) ──────────────────────────────
  if (audioSource) {
    const totalAudio = outChannels[0].length;
    const chunk = sampleRate; // 1 second per sample
    for (let start = 0; start < totalAudio; start += chunk) {
      if (cancelled) throw new Error('cancelled');
      const frames = Math.min(chunk, totalAudio - start);
      const planar = new Float32Array(frames * numChannels);
      for (let c = 0; c < numChannels; c++) {
        planar.set(outChannels[c].subarray(start, start + frames), c * frames);
      }
      const sample = new AudioSample({
        data: planar,
        format: 'f32-planar',
        numberOfChannels: numChannels,
        sampleRate,
        timestamp: start / sampleRate,
      });
      await audioSource.add(sample);
      sample.close();
      post({ type: 'progress', stage: 'audio', ratio: Math.min(1, (start + frames) / totalAudio) });
    }
    audioSource.close();
  }

  post({ type: 'progress', stage: 'finalise', ratio: 1 });
  await output.finalize();
  background?.close();

  const buffer = output.target.buffer;
  if (!buffer) throw new Error('Encoding finished but produced no data.');
  // Copy into a plain ArrayBuffer so it can be transferred under TS strict.
  const copy = buffer.slice(0);
  post({ type: 'done', buffer: copy, mime: 'video/mp4', hasAudio: !!audioSource }, [copy]);
}
