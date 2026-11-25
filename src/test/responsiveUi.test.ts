import { describe, expect, it } from 'vitest';
import { getStudioUiScale } from '../services/responsiveUi';

describe('responsive workbench UI scale', () => {
  it('keeps a 1440 CSS-pixel work area at the original scale', () => {
    expect(getStudioUiScale(1440)).toBe(1);
  });

  it('scales down narrow windows without shrinking below the readable floor', () => {
    expect(getStudioUiScale(800)).toBeCloseTo(0.72);
    expect(getStudioUiScale(400)).toBe(0.72);
  });

  it('does not enlarge the original UI on very wide windows', () => {
    expect(getStudioUiScale(2560)).toBe(1);
  });
});
