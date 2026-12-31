/**
 * @module audio/stormAudio
 *
 * Storm sound effects generated in the browser with the Web Audio API: a
 * looping ambience of sea, rain and wind, plus thunder. Everything is
 * synthesised from noise, so there are no audio files to license or download.
 * How each one sounds at each level is set in `stormLevels.ts`.
 *
 * Browsers only allow sound after a user gesture, so call {@link StormAudio.start}
 * from a click handler. In environments without Web Audio (e.g. tests) every
 * method is a safe no-op.
 */
import { STORM_LEVELS, type Range, type StormLevel, type StormSettings } from './stormLevels';

/** Overall volume when sound is on (0–1). Kept low so the guide's voice is heard over it. */
const MASTER_VOLUME = 0.35;

/**
 * How fast the storm changes level: about 95% there after three times this many seconds. It
 * builds up faster than it dies down.
 */
const RISE_SECONDS = 1;
const FALL_SECONDS = 2.2;
/** The same, for thunder still rolling when the level has none. */
const HUSH_SECONDS = 0.4;

/**
 * Wait before the thunder that answers when he gets angrier, in ms. Long enough for the first
 * lightning of a furious mood to come first: its thunder then takes this one's place.
 */
const ANSWER_MS = 1000;
/** Thunder follows its lightning by this many ms, because light travels faster than sound. */
const AFTER_LIGHTNING_MS: Range = [150, 700];

/** A random number in a range. */
const between = ([min, max]: Range) => min + Math.random() * (max - min);

/** The parts of the sound that change with the level. */
interface StormControls {
  sea: AudioParam;
  seaTone: AudioParam;
  seaSpeed: AudioParam;
  rain: AudioParam;
  wind: AudioParam;
  windTone: AudioParam;
}

/** How long the end of a noise loop blends into its start, in seconds. */
const LOOP_BLEND_SECONDS = 0.5;

/**
 * Fills a buffer with noise that loops without a seam. Deep noise drifts, so its last sample is
 * far from its first, and the jump between them would be heard as a thump on every loop. Some
 * extra noise is made past the end and blended into the start, so the end carries on into it.
 *
 * @param ctx - Audio context that will play the buffer.
 * @param seconds - Length of the buffer.
 * @param brown - `true` for deep "brown" noise (rumble), `false` for white noise (hiss).
 */
function createNoiseBuffer(ctx: AudioContext, seconds: number, brown: boolean): AudioBuffer {
  const length = Math.floor(ctx.sampleRate * seconds);
  const blend = Math.floor(ctx.sampleRate * LOOP_BLEND_SECONDS);
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  let last = 0;
  for (let i = 0; i < length + blend; i++) {
    const white = Math.random() * 2 - 1;
    last = (last + 0.02 * white) / 1.02;
    const sample = brown ? last * 3.5 : white;
    if (i < length) {
      data[i] = sample;
    } else {
      // Sine and cosine keep the loudness even through the blend.
      const angle = (((i - length) / blend) * Math.PI) / 2;
      const start = data[i - length] ?? 0;
      data[i - length] = sample * Math.cos(angle) + start * Math.sin(angle);
    }
  }
  return buffer;
}

/** Plays the storm ambience and thunder. The intro and the chat share one instance. */
export class StormAudio {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private brownNoise: AudioBuffer | null = null;
  private whiteNoise: AudioBuffer | null = null;
  private controls: StormControls | null = null;
  /** All thunder goes through here, so it can be hushed. */
  private thunderBus: GainNode | null = null;
  private thunderTimer: ReturnType<typeof setTimeout> | undefined;
  private level: StormLevel = 'intro';

  /** Whether sound has been started and not stopped. */
  get isRunning(): boolean {
    return this.ctx !== null;
  }

  /** Starts the ambience (fading in). Safe to call more than once. */
  start(): void {
    if (this.ctx || typeof window === 'undefined' || !window.AudioContext) return;

    const ctx = new window.AudioContext();
    const master = ctx.createGain();
    master.gain.setValueAtTime(0, ctx.currentTime);
    master.gain.linearRampToValueAtTime(MASTER_VOLUME, ctx.currentTime + 3);
    master.connect(ctx.destination);

    this.ctx = ctx;
    this.master = master;
    this.brownNoise = createNoiseBuffer(ctx, 16, true);
    this.whiteNoise = createNoiseBuffer(ctx, 4, false);
    this.thunderBus = ctx.createGain();
    this.thunderBus.gain.value = this.settings.thunder ? 1 : 0;
    this.thunderBus.connect(master);

    this.controls = {
      ...this.startSea(ctx, master, this.brownNoise),
      ...this.startRain(ctx, master, this.whiteNoise),
      ...this.startWind(ctx, master, this.whiteNoise),
    };
    this.scheduleThunder();
  }

  private get settings(): StormSettings {
    return STORM_LEVELS[this.level];
  }

  /**
   * Fades to another level. When he gets angrier, thunder answers. Works before
   * {@link StormAudio.start} too: the storm then starts at that level.
   */
  setLevel(level: StormLevel): void {
    if (level === this.level) return;
    const isRising = STORM_LEVELS[level].sea > this.settings.sea;
    this.level = level;

    const { ctx, controls, thunderBus, settings } = this;
    if (!ctx || !controls || !thunderBus) return;
    const now = ctx.currentTime;
    const seconds = isRising ? RISE_SECONDS : FALL_SECONDS;
    for (const name of Object.keys(controls) as (keyof StormControls)[]) {
      controls[name].setTargetAtTime(settings[name], now, seconds);
    }
    thunderBus.gain.setTargetAtTime(settings.thunder ? 1 : 0, now, HUSH_SECONDS);
    this.scheduleThunder(isRising ? ANSWER_MS : undefined);
  }

  /** Call when lightning is seen: its thunder follows, unless this level has none. */
  strike(): void {
    this.scheduleThunder(between(AFTER_LIGHTNING_MS));
  }

  /** Holds the sound while the page is hidden, and carries on after. */
  setPaused(paused: boolean): void {
    if (!this.ctx) return;
    // Fails only if the audio device is gone, and then there is nothing to hear.
    (paused ? this.ctx.suspend() : this.ctx.resume()).catch(() => undefined);
  }

  /**
   * Plans the next clap in place of the one that was planned, so claps never bunch up.
   *
   * @param delay - Wait in ms. Leave it out for the level's own rhythm.
   */
  private scheduleThunder(delay?: number): void {
    clearTimeout(this.thunderTimer);
    const { thunder } = this.settings;
    if (!this.ctx || !thunder) return;
    const wait = delay ?? (thunder.every && between(thunder.every) * 1000);
    if (wait === null) return;
    this.thunderTimer = setTimeout(() => {
      // While paused the audio clock stands still, so claps would pile up and all play at once.
      if (this.ctx?.state === 'running') this.thunder(between(thunder.strength), thunder.distance);
      this.scheduleThunder();
    }, wait);
  }

  /**
   * Silences the sound (within a few milliseconds) or fades it back in, without
   * stopping it. Any fade still scheduled, such as the fade-in from
   * {@link StormAudio.start}, is cancelled first: otherwise it would carry on
   * after muting and bring the storm back.
   */
  setMuted(muted: boolean): void {
    if (!this.ctx || !this.master) return;
    const gain = this.master.gain;
    const now = this.ctx.currentTime;
    gain.cancelScheduledValues(now);
    gain.setValueAtTime(gain.value, now);
    gain.setTargetAtTime(muted ? 0 : MASTER_VOLUME, now, muted ? 0.02 : 0.25);
  }

  /**
   * Plays one thunder clap: a sharp crack followed by a long rolling rumble.
   *
   * @param strength - Loudness from 0 to 1.
   * @param distance - 0 is overhead. Towards 1 the crack is lost and the rumble gets duller.
   */
  thunder(strength = 1, distance = 0): void {
    const { ctx, thunderBus, brownNoise, whiteNoise } = this;
    if (!ctx || !thunderBus || !brownNoise || !whiteNoise) return;
    const t = ctx.currentTime;

    // Crack: a short burst of hiss swept downwards.
    const crack = ctx.createBufferSource();
    crack.buffer = whiteNoise;
    const crackFilter = ctx.createBiquadFilter();
    crackFilter.type = 'bandpass';
    crackFilter.frequency.setValueAtTime(2500, t);
    crackFilter.frequency.exponentialRampToValueAtTime(200, t + 0.6);
    const crackGain = ctx.createGain();
    crackGain.gain.setValueAtTime(0, t);
    crackGain.gain.linearRampToValueAtTime(0.5 * strength * (1 - distance), t + 0.01);
    crackGain.gain.exponentialRampToValueAtTime(0.001, t + 0.8);
    crack.connect(crackFilter).connect(crackGain).connect(thunderBus);
    crack.start(t, Math.random() * 3);
    crack.stop(t + 1);

    // Rumble: deep noise that swells, rolls, then dies away.
    const duration = 5 + Math.random() * 3;
    const rumble = ctx.createBufferSource();
    rumble.buffer = brownNoise;
    const rumbleFilter = ctx.createBiquadFilter();
    rumbleFilter.type = 'lowpass';
    rumbleFilter.frequency.setValueAtTime(400 - 220 * distance, t);
    rumbleFilter.frequency.exponentialRampToValueAtTime(90, t + duration);
    const rumbleGain = ctx.createGain();
    rumbleGain.gain.setValueAtTime(0, t);
    rumbleGain.gain.linearRampToValueAtTime(1.6 * strength, t + 0.12);
    rumbleGain.gain.exponentialRampToValueAtTime(0.7 * strength, t + 0.9);
    rumbleGain.gain.linearRampToValueAtTime(1.1 * strength, t + 1.6);
    rumbleGain.gain.exponentialRampToValueAtTime(0.001, t + duration);
    rumble.connect(rumbleFilter).connect(rumbleGain).connect(thunderBus);
    rumble.start(t, Math.random() * 2);
    rumble.stop(t + duration);
  }

  /**
   * Plays stone cracking: a few dry snaps close together, with a low thud under the loud ones.
   *
   * @param strength - From 0 to 1. Stronger is louder, with more snaps.
   */
  crack(strength = 1): void {
    const { ctx, master, brownNoise, whiteNoise } = this;
    if (!ctx || !master || !brownNoise || !whiteNoise) return;

    /** Noise that starts at full volume and dies away. */
    const burst = (
      noise: AudioBuffer,
      type: BiquadFilterType,
      frequency: number,
      volume: number,
      at: number,
      seconds: number,
    ) => {
      const source = ctx.createBufferSource();
      source.buffer = noise;
      const filter = ctx.createBiquadFilter();
      filter.type = type;
      filter.frequency.value = frequency;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(volume, at);
      gain.gain.exponentialRampToValueAtTime(0.001, at + seconds);
      source.connect(filter).connect(gain).connect(master);
      source.start(at, Math.random() * 3);
      source.stop(at + seconds);
    };

    let at = ctx.currentTime;
    const snaps = 3 + Math.round(strength * 6);
    for (let i = 0; i < snaps; i++) {
      const volume = (0.5 + strength) * between([0.5, 1]);
      burst(whiteNoise, 'bandpass', between([900, 3200]), volume, at, between([0.03, 0.09]));
      at += between([0.02, 0.09]);
    }
    if (strength > 0.5) {
      burst(brownNoise, 'lowpass', 220, 2 * strength, ctx.currentTime, 0.4 + strength * 0.8);
    }
  }

  /** Fades out and releases the audio device. */
  stop(): void {
    const { ctx, master } = this;
    if (!ctx || !master) return;
    clearTimeout(this.thunderTimer);
    master.gain.cancelScheduledValues(ctx.currentTime);
    master.gain.setValueAtTime(master.gain.value, ctx.currentTime);
    master.gain.setTargetAtTime(0, ctx.currentTime, 0.3);
    setTimeout(() => void ctx.close(), 1500);
    this.ctx = null;
    this.master = null;
    this.controls = null;
    this.thunderBus = null;
  }

  /** Low, surging wash of waves: filtered noise whose volume rises and falls. */
  private startSea(ctx: AudioContext, master: GainNode, noise: AudioBuffer) {
    const source = ctx.createBufferSource();
    source.buffer = noise;
    source.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = this.settings.seaTone;
    const gain = ctx.createGain();
    gain.gain.value = 0.45;

    // A slow oscillator makes the volume swell like breaking waves.
    const swell = ctx.createOscillator();
    swell.frequency.value = this.settings.seaSpeed;
    const swellDepth = ctx.createGain();
    swellDepth.gain.value = 0.3;
    swell.connect(swellDepth).connect(gain.gain);

    const level = ctx.createGain();
    level.gain.value = this.settings.sea;

    source.connect(filter).connect(gain).connect(level).connect(master);
    source.start();
    swell.start();
    return { sea: level.gain, seaTone: filter.frequency, seaSpeed: swell.frequency };
  }

  /** Steady rain hiss: high-passed white noise. */
  private startRain(ctx: AudioContext, master: GainNode, noise: AudioBuffer) {
    const source = ctx.createBufferSource();
    source.buffer = noise;
    source.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = 3000;
    const level = ctx.createGain();
    level.gain.value = this.settings.rain;

    source.connect(filter).connect(level).connect(master);
    source.start();
    return { rain: level.gain };
  }

  /** Howling wind: a narrow band of noise that wanders in pitch and comes in gusts. */
  private startWind(ctx: AudioContext, master: GainNode, noise: AudioBuffer) {
    const source = ctx.createBufferSource();
    source.buffer = noise;
    source.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = 6;
    filter.frequency.value = this.settings.windTone;
    const gusts = ctx.createGain();
    gusts.gain.value = 0.6;
    const level = ctx.createGain();
    level.gain.value = this.settings.wind;

    // Two slow oscillators at speeds that don't line up, so the wind never seems to repeat.
    const gustSpeed = ctx.createOscillator();
    gustSpeed.frequency.value = 0.07;
    const gustDepth = ctx.createGain();
    gustDepth.gain.value = 0.4;
    gustSpeed.connect(gustDepth).connect(gusts.gain);
    const howlSpeed = ctx.createOscillator();
    howlSpeed.frequency.value = 0.19;
    const howlDepth = ctx.createGain();
    howlDepth.gain.value = 90;
    howlSpeed.connect(howlDepth).connect(filter.frequency);

    source.connect(filter).connect(gusts).connect(level).connect(master);
    source.start();
    gustSpeed.start();
    howlSpeed.start();
    return { wind: level.gain, windTone: filter.frequency };
  }
}
