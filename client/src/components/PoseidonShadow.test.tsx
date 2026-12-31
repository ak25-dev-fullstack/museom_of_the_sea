// @vitest-environment jsdom
// The client has no shared test setup, so this file sets up its own DOM.
import '@testing-library/jest-dom/vitest';
import { cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PoseidonShadow } from './PoseidonShadow';
import { drawShadowFrame, type ShadowFrame } from './poseidonShadowDraw';
import { SHADOW_LOOKS, blendLook, chooseShadowLook } from './poseidonShadowLooks';

vi.mock('./poseidonShadowDraw', () => ({ drawShadowFrame: vi.fn() }));

describe('chooseShadowLook', () => {
  const base = { mode: 'immersion', isLocked: false, isWrathBlackout: false } as const;

  it.each(['calm', 'agitated', 'furious'] as const)('follows a %s mood in Immersion', (mood) => {
    expect(chooseShadowLook({ ...base, mood })).toBe(mood);
  });

  it('stays calm in Learning Mode', () => {
    expect(chooseShadowLook({ ...base, mode: 'learning', mood: 'furious' })).toBe('calm');
  });

  it.each(['learning', 'immersion'] as const)('sinks during a lockout in %s', (mode) => {
    expect(chooseShadowLook({ ...base, mode, mood: 'furious', isLocked: true })).toBe('sunken');
  });

  it('towers during the wrath blackout', () => {
    expect(
      chooseShadowLook({ ...base, mood: 'furious', isLocked: true, isWrathBlackout: true }),
    ).toBe('furious');
  });
});

describe('blendLook', () => {
  it('moves numbers and colours part of the way', () => {
    const { calm, furious } = SHADOW_LOOKS;
    const half = blendLook(calm, furious, 0.5);
    expect(half.trident).toBeCloseTo(0.5);
    expect(half.glow[0]).toBeCloseTo((calm.glow[0] + furious.glow[0]) / 2);
    expect(blendLook(calm, furious, 1)).toEqual(furious);
  });
});

describe('SHADOW_LOOKS', () => {
  it('holds up his hand only during a lockout, with lightning but no strikes', () => {
    const { calm, agitated, furious, sunken } = SHADOW_LOOKS;
    expect([calm, agitated, furious].map((look) => look.halt)).toEqual([0, 0, 0]);
    expect(sunken.halt).toBe(1);
    expect(sunken.storm).toBeGreaterThan(0);
    // Strikes, and the thunder that follows them, start above 0.6.
    expect(sunken.storm).toBeLessThanOrEqual(0.6);
  });
});

describe('PoseidonShadow', () => {
  let frames: FrameRequestCallback[] = [];
  let now = 0;

  /** Runs the animation for some frames, about 33 ms apart. */
  function play(count: number) {
    for (let i = 0; i < count; i++) {
      now += 34;
      frames.splice(0).forEach((frame) => frame(now));
    }
  }
  const drawn = () => vi.mocked(drawShadowFrame).mock.calls.map((call): ShadowFrame => call[2]);

  function setReducedMotion(matches: boolean) {
    vi.stubGlobal('matchMedia', () => ({ matches }));
  }

  beforeEach(() => {
    frames = [];
    now = 0;
    vi.mocked(drawShadowFrame).mockClear();
    vi.spyOn(performance, 'now').mockImplementation(() => now);
    vi.stubGlobal('requestAnimationFrame', (frame: FrameRequestCallback) => frames.push(frame));
    vi.stubGlobal('cancelAnimationFrame', () => {
      frames = [];
    });
    // jsdom cannot draw, so hand out a stand-in with just the canvas on it.
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(function (
      this: HTMLCanvasElement,
    ) {
      return { canvas: this } as unknown as GPUCanvasContext;
    } as never);
    setReducedMotion(false);
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('draws less often on a slow device, to leave time for the chat', () => {
    vi.mocked(drawShadowFrame).mockImplementation(() => {
      now += 60;
    });
    render(<PoseidonShadow look="calm" />);
    for (let i = 0; i < 300; i++) {
      now += 16;
      frames.splice(0).forEach((frame) => frame(now));
    }
    const share = (drawn().length * 60) / now;
    vi.mocked(drawShadowFrame).mockReset();
    expect(share).toBeLessThan(0.45);
  });

  it('is hidden from screen readers', () => {
    const { container } = render(<PoseidonShadow look="calm" />);
    expect(container.querySelector('.poseidon-shadow')).toHaveAttribute('aria-hidden', 'true');
  });

  it('blends into a new mood instead of jumping', () => {
    const { rerender } = render(<PoseidonShadow look="calm" />);
    play(2);
    rerender(<PoseidonShadow look="furious" />);
    play(1);
    expect(drawn().at(-1)?.look.trident).toBeGreaterThan(0);
    expect(drawn().at(-1)?.look.trident).toBeLessThan(0.2);
    play(120);
    expect(drawn().at(-1)?.look.trident).toBeCloseTo(1, 1);
  });

  it('keeps lightning strikes at least six seconds apart, and only when furious', () => {
    const { rerender } = render(<PoseidonShadow look="agitated" />);
    play(300);
    expect(drawn().every((frame) => frame.flash === 0)).toBe(true);

    vi.mocked(drawShadowFrame).mockClear();
    rerender(<PoseidonShadow look="furious" />);
    play(900);
    const strikes = drawn().flatMap((frame, i) => (frame.flash === 1 ? [i * 34] : []));
    expect(strikes.length).toBeGreaterThan(1);
    strikes.slice(1).forEach((time, i) => {
      expect(time - (strikes[i] ?? 0)).toBeGreaterThanOrEqual(6000);
    });
  });

  it('reports each strike once, and none with reduced motion', () => {
    const onStrike = vi.fn();
    render(<PoseidonShadow look="furious" onStrike={onStrike} />);
    play(900);
    const strikes = drawn().filter((frame) => frame.flash === 1);
    expect(strikes.length).toBeGreaterThan(1);
    expect(onStrike).toHaveBeenCalledTimes(strikes.length);
    cleanup();

    onStrike.mockClear();
    setReducedMotion(true);
    render(<PoseidonShadow look="furious" onStrike={onStrike} />);
    play(900);
    expect(onStrike).not.toHaveBeenCalled();
  });

  it('draws one still picture per look with reduced motion', () => {
    setReducedMotion(true);
    const { rerender } = render(<PoseidonShadow look="calm" />);
    play(30);
    expect(drawn()).toHaveLength(1);

    rerender(<PoseidonShadow look="furious" />);
    play(30);
    expect(drawn()).toHaveLength(2);
    expect(drawn()[1]).toMatchObject({ look: SHADOW_LOOKS.furious, flash: 0 });
  });

  it('stops drawing when it is removed', () => {
    const { unmount } = render(<PoseidonShadow look="calm" />);
    play(2);
    unmount();
    expect(frames).toHaveLength(0);
  });
});
