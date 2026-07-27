// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Ben Richardson <hi@ben.gy>
// Additional permissions under AGPL-3.0 section 7 — see ADDITIONAL-TERMS.md.

export type WaveStyle = 'bars' | 'mirror' | 'wave';
export type Aspect = 'square' | 'portrait' | 'landscape';
export type PaletteId = 'studio' | 'mono' | 'ocean' | 'sunset' | 'forest';

/** User-controlled render settings. Serialisable — persisted to localStorage. */
export interface RenderSettings {
  style: WaveStyle;
  aspect: Aspect;
  palette: PaletteId;
  fps: number;
  /** Overlay caption (may be empty). */
  caption: string;
  /** Draw a thin progress bar along the bottom. */
  showProgressBar: boolean;
  /** Number of bars for the bars/mirror styles. */
  barCount: number;
  /** Visual gain multiplier applied to computed magnitudes (0.5–2.5). */
  sensitivity: number;
}

export interface PixelSize {
  width: number;
  height: number;
}

/** A resolved, ready-to-paint palette. */
export interface ResolvedPalette {
  /** Two background shades for a vertical gradient. */
  bg: [string, string];
  /** Horizontal gradient stops for the waveform. */
  bars: string[];
  /** Dim colour for the un-played part of the `wave` style. */
  barsDim: string;
  text: string;
  /** Scrim drawn over a background image for legibility. */
  scrim: string;
}

/** Everything the worker needs to render + encode, sent once. */
export interface RenderRequest {
  channels: Float32Array[];
  sampleRate: number;
  durationSec: number;
  settings: RenderSettings;
  /** Optional background image, decoded worker-side. */
  backgroundImage: Blob | null;
}

export type WorkerOut =
  | { type: 'progress'; stage: 'render' | 'audio' | 'finalise'; ratio: number; note?: string }
  | { type: 'log'; level: 'info' | 'warn' | 'error'; message: string }
  | { type: 'done'; buffer: ArrayBuffer; mime: string; hasAudio: boolean }
  | { type: 'error'; code: 'no-avc' | 'cancelled' | 'failed'; message: string };
