// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { StormAudio } from './stormAudio';
import { STORM_LEVELS } from './stormLevels';

/** One audio setting. It jumps straight to its target, as the tests don't listen to fades. */
class FakeParam {
  value = 0;
  setValueAtTime = (value: number) => (this.value = value);
  linearRampToValueAtTime = this.setValueAtTime;
  exponentialRampToValueAtTime = this.setValueAtTime;
  setTargetAtTime = this.setValueAtTime;
  cancelScheduledValues = () => undefined;
}

const fakeNode = () => ({
  gain: new FakeParam(),
  frequency: new FakeParam(),
  Q: new FakeParam(),
  connect: (next: unknown) => next,
  start: () => undefined,
  stop: () => undefined,
});

/** Just enough of Web Audio, which jsdom does not have. */
class FakeAudioContext {
  static latest: FakeAudioContext;
  sampleRate = 100;
  currentTime = 0;
  destination = {};
  state = 'running';
  createGain = fakeNode;
  createBiquadFilter = fakeNode;
  createOscillator = fakeNode;
  createBufferSource = fakeNode;
  createBuffer = (_channels: number, length: number) => {
    const data = new Float32Array(length);
    return { getChannelData: () => data };
  };
  suspend = async () => void (this.state = 'suspended');
  resume = async () => void (this.state = 'running');
  close = async () => void (this.state = 'closed');
  constructor() {
    FakeAudioContext.latest = this;
  }
}

describe('StormAudio', () => {
  let storm: StormAudio;
  let thunder: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal('AudioContext', FakeAudioContext);
    storm = new StormAudio();
    thunder = vi.spyOn(storm, 'thunder');
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('leaves the thunder of the intro to its lightning', () => {
    storm.start();
    vi.advanceTimersByTime(60_000);
    expect(thunder).not.toHaveBeenCalled();
  });

  it('answers with thunder when he gets angrier, then keeps the rhythm of the level', () => {
    storm.start();
    storm.setLevel('calm');
    storm.setLevel('locked');

    vi.advanceTimersByTime(1000);
    expect(thunder).toHaveBeenCalledTimes(1);

    const [shortest, longest] = STORM_LEVELS.locked.thunder!.every!;
    vi.advanceTimersByTime(shortest * 1000 - 1);
    expect(thunder).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime((longest - shortest) * 1000 + 1);
    expect(thunder).toHaveBeenCalledTimes(2);
  });

  it('does not answer with thunder when he calms down', () => {
    storm.start();
    storm.setLevel('wrath');
    vi.advanceTimersByTime(1000);
    thunder.mockClear();

    storm.setLevel('agitated');
    vi.advanceTimersByTime(STORM_LEVELS.agitated.thunder!.every![0] * 1000 - 1);
    expect(thunder).not.toHaveBeenCalled();
  });

  it('starts no more thunder once he is calm, even after lightning', () => {
    storm.start();
    storm.setLevel('furious');
    storm.strike();
    storm.setLevel('calm');
    storm.strike();
    vi.advanceTimersByTime(60_000);
    expect(thunder).not.toHaveBeenCalled();
  });

  it('plays one clap, not two, when lightning comes as he gets angrier', () => {
    storm.start();
    storm.setLevel('furious');
    vi.advanceTimersByTime(600);
    storm.strike();
    vi.advanceTimersByTime(5000);
    expect(thunder).toHaveBeenCalledTimes(1);
  });

  it('plays no thunder while paused, and carries on after', () => {
    storm.start();
    storm.setLevel('wrath');
    storm.setPaused(true);
    vi.advanceTimersByTime(60_000);
    expect(thunder).not.toHaveBeenCalled();

    storm.setPaused(false);
    vi.advanceTimersByTime(STORM_LEVELS.wrath.thunder!.every![1] * 1000);
    expect(thunder).toHaveBeenCalled();
  });

  it('stops for good', () => {
    storm.start();
    storm.setLevel('blackout');
    storm.stop();
    vi.advanceTimersByTime(60_000);
    expect(thunder).not.toHaveBeenCalled();
    expect(FakeAudioContext.latest.state).toBe('closed');
  });

  it('does nothing, without errors, where there is no Web Audio', () => {
    vi.stubGlobal('AudioContext', undefined);
    storm.start();
    storm.setLevel('furious');
    storm.strike();
    storm.setMuted(true);
    storm.setPaused(true);
    storm.stop();
    expect(storm.isRunning).toBe(false);
  });
});
