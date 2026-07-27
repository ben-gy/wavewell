// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Ben Richardson <hi@ben.gy>
// Additional permissions under AGPL-3.0 section 7 — see ADDITIONAL-TERMS.md.

import { describe, expect, it } from 'vitest';
import { ALL_PALETTES, dimensionsFor, resolvePalette } from '../src/theme.ts';

describe('dimensionsFor', () => {
  it('returns portrait, square and landscape sizes', () => {
    expect(dimensionsFor('square')).toEqual({ width: 720, height: 720 });
    expect(dimensionsFor('portrait')).toEqual({ width: 720, height: 1280 });
    expect(dimensionsFor('landscape')).toEqual({ width: 1280, height: 720 });
  });
  it('produces even dimensions (H.264 requires even width/height)', () => {
    for (const a of ['square', 'portrait', 'landscape'] as const) {
      const d = dimensionsFor(a);
      expect(d.width % 2).toBe(0);
      expect(d.height % 2).toBe(0);
    }
  });
});

describe('resolvePalette', () => {
  it('returns a complete, valid palette for every id', () => {
    for (const id of ALL_PALETTES) {
      const p = resolvePalette(id);
      expect(p.bars.length).toBeGreaterThanOrEqual(2);
      for (const c of [...p.bars, p.text, p.barsDim, p.bg[0], p.bg[1]]) {
        expect(c).toMatch(/^#[0-9a-f]{6}$/i);
      }
    }
  });
  it('falls back to studio for an unknown id', () => {
    expect(resolvePalette('nope' as never)).toEqual(resolvePalette('studio'));
  });
});
