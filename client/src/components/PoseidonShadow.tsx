/**
 * @module components/PoseidonShadow
 *
 * Poseidon as a giant shadow rising out of a storm behind the chat. His mood changes his pose, the
 * light, the clouds and the waves. The looks live in `poseidonShadowLooks.ts` and the drawing in
 * `poseidonShadowDraw.ts`; this file only runs the animation. It is decorative, so it is hidden
 * from screen readers: `PoseidonMoodBackdrop` announces mood changes in words.
 */
import { useEffect, useRef } from 'react';
import { drawShadowFrame } from './poseidonShadowDraw';
import { SHADOW_LOOKS, blendLook, mix, type ShadowLookName } from './poseidonShadowLooks';
import './PoseidonShadow.css';

/** How quickly a new mood blends in: about 95% there after three times this many seconds. */
const BLEND_SECONDS = 0.6;
/** Drawn small and stretched by CSS: softer edges, and much less work for the browser. */
const RESOLUTION = 0.6;
const MAX_WIDTH = 1100;
/** Plenty for slow waves, and it leaves time for typing and scrolling. */
const FRAME_MS = 1000 / 30;
/** On a slow device he moves less smoothly, so that drawing takes at most a third of the time. */
const MAX_SHARE = 1 / 3;
/** Storm time used for the still picture. */
const STILL_TIME = 4;

export interface PoseidonShadowProps {
  /** Which look to show, from `chooseShadowLook`. */
  look: ShadowLookName;
  /** True while a reply is on its way: his eyes and the light behind him brighten. */
  isThinking?: boolean;
  /** True while the page is turned to stone: he stands still. */
  isFrozen?: boolean;
  /** Called with every flash of lightning, so thunder can follow. Never with reduced motion. */
  onStrike?: () => void;
}

export function PoseidonShadow({
  look,
  isThinking = false,
  isFrozen = false,
  onStrike,
}: PoseidonShadowProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  // The animation starts once and reads the newest props from here, so a new mood only changes
  // what it blends towards.
  const latest = useRef({ look, isThinking, isFrozen, onStrike });
  useEffect(() => {
    latest.current = { look, isThinking, isFrozen, onStrike };
  }, [look, isThinking, isFrozen, onStrike]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    const figure = document.createElement('canvas').getContext('2d');
    const rim = document.createElement('canvas').getContext('2d');
    const clouds = document.createElement('canvas').getContext('2d');
    if (!canvas || !ctx || !figure || !rim || !clouds) return undefined;

    const layers = { figure, rim, clouds };
    const motion = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    let current = SHADOW_LOOKS[latest.current.look];
    let stillLook: ShadowLookName | null = null;
    let stormTime = STILL_TIME;
    let stir = 0;
    let flash = 0;
    let strike = 0;
    let nextStrike = 0;
    let last = performance.now();
    let request = 0;
    /** How long a frame takes to draw, averaged. */
    let drawMs = 0;

    const resize = () => {
      const scale = Math.min(RESOLUTION, MAX_WIDTH / Math.max(1, canvas.clientWidth));
      for (const target of [canvas, figure.canvas, rim.canvas]) {
        target.width = Math.max(1, Math.round(canvas.clientWidth * scale));
        target.height = Math.max(1, Math.round(canvas.clientHeight * scale));
      }
      clouds.canvas.width = Math.ceil(canvas.width / 2);
      clouds.canvas.height = Math.ceil(canvas.height / 2);
      stillLook = null;
    };

    const tick = (now: number) => {
      request = requestAnimationFrame(tick);
      const name = latest.current.look;

      if (motion?.matches) {
        // Reduced motion: a still picture, drawn again only when the look or size changes.
        if (stillLook !== name) {
          stillLook = name;
          current = SHADOW_LOOKS[name];
          drawShadowFrame(ctx, layers, { look: current, t: STILL_TIME, stir: 0, flash: 0, strike });
        }
        return;
      }

      if (now - last < Math.max(FRAME_MS, drawMs / MAX_SHARE) - 2) return;
      // Capped, so a tab that was in the background carries on without a jump.
      const frozen = latest.current.isFrozen;
      const dt = frozen ? 0 : Math.min((now - last) / 1000, 0.1);
      last = now;
      stillLook = null;
      current = blendLook(current, SHADOW_LOOKS[name], 1 - Math.exp(-dt / BLEND_SECONDS));
      stormTime += dt * current.speed;
      stir = mix(stir, latest.current.isThinking ? 1 : 0, 1 - Math.exp(-dt / 0.4));

      // One fading flash as he turns furious, then one every 6 to 11 seconds. Strikes are never
      // closer than that, far below the limit of three flashes a second.
      flash *= Math.exp(-dt / 0.35);
      if (!frozen && current.storm > 0.6 && now >= nextStrike) {
        flash = 1;
        strike += 1;
        latest.current.onStrike?.();
        nextStrike = now + 6000 + Math.random() * 5000;
      }
      const started = performance.now();
      drawShadowFrame(ctx, layers, { look: current, t: stormTime, stir, flash, strike });
      drawMs = mix(drawMs, performance.now() - started, 0.1);
    };

    resize();
    window.addEventListener('resize', resize);
    request = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(request);
      window.removeEventListener('resize', resize);
    };
  }, []);

  return (
    <div className="poseidon-shadow" data-look={look} aria-hidden="true">
      <canvas ref={canvasRef} className="poseidon-shadow__canvas" />
      <div className="poseidon-shadow__shade" />
    </div>
  );
}
