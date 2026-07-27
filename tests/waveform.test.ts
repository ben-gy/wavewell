// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Ben Richardson <hi@ben.gy>
// Additional permissions under AGPL-3.0 section 7 — see ADDITIONAL-TERMS.md.

import { describe, expect, it } from 'vitest';
import {
  computePeakEnvelope,
  computeSpectrumBars,
  fftRadix2,
  hann,
  mixToMono,
  nextPow2,
  smoothBars,
} from '../src/waveform.ts';

function makeTone(freq: number, sampleRate: number, seconds: number, amp = 1): Float32Array {
  const n = Math.floor(sampleRate * seconds);
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) out[i] = amp * Math.sin((2 * Math.PI * freq * i) / sampleRate);
  return out;
}

describe('mixToMono', () => {
  it('returns the single channel unchanged for mono', () => {
    const ch = new Float32Array([0.1, -0.2, 0.3]);
    expect(mixToMono([ch])).toBe(ch);
  });
  it('averages two channels', () => {
    const l = new Float32Array([1, 0, -1]);
    const r = new Float32Array([-1, 0, 1]);
    expect(Array.from(mixToMono([l, r]))).toEqual([0, 0, 0]);
  });
  it('handles empty input', () => {
    expect(mixToMono([]).length).toBe(0);
  });
  it('tolerates channels of differing length', () => {
    const a = new Float32Array([1, 1, 1, 1]);
    const b = new Float32Array([1, 1]);
    const m = mixToMono([a, b]);
    expect(m.length).toBe(4);
    expect(m[0]).toBeCloseTo(1);
    expect(m[3]).toBeCloseTo(0.5);
  });
});

describe('nextPow2', () => {
  it('rounds up to the next power of two', () => {
    expect(nextPow2(1)).toBe(1);
    expect(nextPow2(3)).toBe(4);
    expect(nextPow2(1025)).toBe(2048);
  });
});

describe('fftRadix2', () => {
  it('throws on non-power-of-two length', () => {
    expect(() => fftRadix2(new Float32Array(3), new Float32Array(3))).toThrow();
  });
  it('is a no-op for length <= 1', () => {
    const re = new Float32Array([5]);
    const im = new Float32Array([0]);
    fftRadix2(re, im);
    expect(re[0]).toBe(5);
  });
  it('puts a pure sinusoid’s energy in the expected bin', () => {
    const N = 64;
    const bin = 8;
    const re = new Float32Array(N);
    const im = new Float32Array(N);
    for (let i = 0; i < N; i++) re[i] = Math.cos((2 * Math.PI * bin * i) / N);
    fftRadix2(re, im);
    const mag = (k: number) => Math.hypot(re[k], im[k]);
    let maxK = 0;
    let maxV = 0;
    for (let k = 1; k < N / 2; k++) {
      if (mag(k) > maxV) {
        maxV = mag(k);
        maxK = k;
      }
    }
    expect(maxK).toBe(bin);
    expect(mag(bin)).toBeCloseTo(N / 2, 1);
  });
  it('computes the DC term as the sum for a constant signal', () => {
    const N = 8;
    const re = new Float32Array(N).fill(2);
    const im = new Float32Array(N);
    fftRadix2(re, im);
    expect(re[0]).toBeCloseTo(16, 5);
    expect(im[0]).toBeCloseTo(0, 5);
  });
});

describe('hann', () => {
  it('is memoised and starts/ends near zero', () => {
    const w = hann(16);
    expect(hann(16)).toBe(w);
    expect(w[0]).toBeCloseTo(0, 6);
    expect(w[8]).toBeCloseTo(1, 6);
  });
});

describe('computeSpectrumBars', () => {
  const sr = 44100;
  it('returns barCount values clamped to 0..1', () => {
    const tone = makeTone(1000, sr, 0.2, 0.8);
    const bars = computeSpectrumBars(tone, sr, tone.length / 2, 2048, 48, 1);
    expect(bars.length).toBe(48);
    for (const v of bars) {
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThanOrEqual(1);
    }
  });
  it('puts more energy near the tone frequency than far from it', () => {
    const tone = makeTone(400, sr, 0.2, 0.9);
    const bars = computeSpectrumBars(tone, sr, tone.length / 2, 2048, 32, 1.2);
    // 400 Hz sits in the lower third of a 40..16000 Hz log range.
    const lowMax = Math.max(...Array.from(bars.slice(0, 16)));
    const highMax = Math.max(...Array.from(bars.slice(24)));
    expect(lowMax).toBeGreaterThan(highMax);
  });
  it('is near-silent for a zero signal', () => {
    const bars = computeSpectrumBars(new Float32Array(4096), sr, 2048, 2048, 24, 1);
    expect(Math.max(...Array.from(bars))).toBeLessThan(0.05);
  });
  it('handles empty input without throwing', () => {
    expect(computeSpectrumBars(new Float32Array(0), sr, 0, 2048, 20, 1).length).toBe(20);
  });
});

describe('computePeakEnvelope', () => {
  it('normalises the loudest bucket to ~sensitivity', () => {
    const sig = new Float32Array(1000);
    for (let i = 500; i < 600; i++) sig[i] = 0.5;
    const env = computePeakEnvelope(sig, 10, 1);
    expect(Math.max(...Array.from(env))).toBeCloseTo(1, 5);
  });
  it('clamps to 1 when sensitivity pushes past full scale', () => {
    const sig = new Float32Array(200).fill(0.4);
    const env = computePeakEnvelope(sig, 8, 2.5);
    expect(Math.max(...Array.from(env))).toBeLessThanOrEqual(1);
    expect(Math.max(...Array.from(env))).toBeCloseTo(1, 5);
  });
  it('handles empty input and zero buckets', () => {
    expect(computePeakEnvelope(new Float32Array(0), 4, 1).length).toBe(4);
    expect(computePeakEnvelope(new Float32Array([1, 2]), 0, 1).length).toBe(0);
  });
});

describe('smoothBars', () => {
  it('rises fast (attack) and falls slow (release)', () => {
    const prev = new Float32Array([0, 1]);
    const next = new Float32Array([1, 0]);
    const out = smoothBars(prev, next, 0.5, 0.1);
    expect(out[0]).toBeCloseTo(0.5, 5); // attack toward 1
    expect(out[1]).toBeCloseTo(0.9, 5); // release toward 0
  });
  it('tolerates a shorter prev array', () => {
    const out = smoothBars(new Float32Array(0), new Float32Array([0.5, 0.5]), 1, 1);
    expect(out[0]).toBeCloseTo(0.5, 5);
  });
});
