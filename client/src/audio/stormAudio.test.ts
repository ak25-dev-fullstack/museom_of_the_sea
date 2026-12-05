import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { StormAudio } from './stormAudio';

/**
 * A gain parameter that records its automation, applying each call's target
 * value so the test can see where the volume ends up.
 */
class FakeParam {
  value = 1;
  /** Scheduled events not yet cancelled, as [kind, target, time]. */
  events: [string, number, number][] = [];
  setValueAtTime(v: number, t: number) {
    this.events.push(['set', v, t]);
  }
  linearRampToValueAtTime(v: number, t: number) {
    this.events.push(['ramp', v, t]);
  }
  exponentialRampToValueAtTime(v: number, t: number) {
    this.events.push(['ramp', v, t]);
  }
  setTargetAtTime(v: number, t: number) {
    this.events.push(['target', v, t]);
  }
  cancelScheduledValues(t: number) {
    this.events = this.events.filter(([, , time]) => time < t);
  }
  /** The value the automation settles on once every event has run. */
  get settled(): number | undefined {
    return [...this.events].sort((a, b) => a[2] - b[2]).at(-1)?.[1];
  }
}

/** Any audio node: connects, starts and stops, with params that record automation. */
function fakeNode() {
  const node = {
    gain: new FakeParam(),
    frequency: new FakeParam(),
    connect: () => node,
    start: () => undefined,
    stop: () => undefined,
  };
  return node;
}

class FakeAudioContext {
  currentTime = 0;
  sampleRate = 8000;
  destination = fakeNode();
  gains: ReturnType<typeof fakeNode>[] = [];
  createGain() {
    const g = fakeNode();
    this.gains.push(g);
    return g;
  }
  createBuffer(_channels: number, length: number) {
    return { getChannelData: () => new Float32Array(length) };
  }
  createBufferSource = fakeNode;
  createBiquadFilter = fakeNode;
  createOscillator = fakeNode;
  close = () => Promise.resolve();
}

describe('StormAudio', () => {
  let ctx: FakeAudioContext;

  beforeEach(() => {
    vi.stubGlobal(
      'AudioContext',
      vi.fn(function () {
        ctx = new FakeAudioContext();
        return ctx;
      }),
    );
  });
  afterEach(() => vi.unstubAllGlobals());

  /** The master volume is the first gain node the storm creates. */
  const master = () => ctx.gains[0]?.gain;

  it('stays silent when muted during the fade-in', () => {
    const storm = new StormAudio();
    storm.start();
    ctx.currentTime = 1; // the 3-second fade-in is still running

    storm.setMuted(true);

    expect(master()?.settled).toBe(0);
  });

  it('comes back when unmuted', () => {
    const storm = new StormAudio();
    storm.start();
    storm.setMuted(true);
    ctx.currentTime = 2;

    storm.setMuted(false);

    expect(master()?.settled).toBeGreaterThan(0);
  });

  it('fades to silence when stopped during the fade-in', () => {
    vi.useFakeTimers();
    const storm = new StormAudio();
    storm.start();
    ctx.currentTime = 0.5;

    storm.stop();

    expect(master()?.settled).toBe(0);
    vi.useRealTimers();
  });
});
