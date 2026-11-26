import { describe, expect, it } from 'vitest';
import { getStudioUiScale } from '../services/responsiveUi';

describe('responsive workbench toolbar scale', () => {
  it('keeps the original scale when the complete toolbar fits', () => {
    expect(getStudioUiScale(1440, 1320)).toBe(1);
    expect(getStudioUiScale(2048, 2200)).toBeCloseTo(0.9309, 3);
  });

  it('scales by measured toolbar content width instead of guessing from viewport width', () => {
    expect(getStudioUiScale(900, 1800)).toBe(0.5);
    expect(getStudioUiScale(1360, 2200)).toBeCloseTo(0.6182, 3);
  });

  it('uses a readable lower bound for extremely narrow windows', () => {
    expect(getStudioUiScale(400, 1600)).toBe(0.48);
  });

  it('does not enlarge a toolbar on very wide windows', () => {
    expect(getStudioUiScale(2560, 1800)).toBe(1);
  });
});
