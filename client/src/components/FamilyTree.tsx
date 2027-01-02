/**
 * @module components/FamilyTree
 *
 * Poseidon's family tree. For the whole family it opens with a picture whose gods fly to their
 * places; for one relative it goes straight to their card. The people are in
 * `content/familyTree.ts`, and where they stand is in `familyTreeLayout.ts`.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import type { FamilyTreeFocus } from '@museum/shared';
import {
  FAMILY_TREE_COPY,
  RELATIVES,
  RELATIVE_IDS,
  portraitOf,
  type RelativeId,
} from '../content/familyTree';
import { useFamilyReveal } from '../hooks/useFamilyReveal';
import type { ChatMode } from '../types/museumOfTheSea';
import { reducedMotion } from '../utils/reducedMotion';
import FamilyTreeCard from './FamilyTreeCard';
import FamilyTreeIntro from './FamilyTreeIntro';
import {
  arrivalOf,
  flightFrom,
  framePicture,
  layOutTree,
  litWith,
  routeToPoseidon,
  type TreeSpace,
} from './familyTreeLayout';
import './FamilyTree.css';

export interface FamilyTreeProps {
  /** Who the tree opens on. */
  focus: FamilyTreeFocus;
  /** The visitor's mode. It decides the hint and what the cards show. */
  mode: ChatMode;
}

export default function FamilyTree({ focus, mode }: FamilyTreeProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const peopleRef = useRef(new Map<RelativeId, HTMLButtonElement>());
  const [space, setSpace] = useState<TreeSpace | null>(null);
  const [openId, setOpenId] = useState<RelativeId | null>(focus === 'everyone' ? null : focus);
  const { reached, start } = useFamilyReveal(focus === 'everyone');
  const layout = useMemo(() => space && layOutTree(space), [space]);
  const isReady = layout !== null && reached('tree');

  // The first measure comes as soon as the dialog around the tree is showing.
  useEffect(() => {
    const root = rootRef.current;
    const stage = stageRef.current;
    if (!root || !stage) return;
    const observer = new ResizeObserver(() => {
      const next: TreeSpace = {
        width: root.clientWidth,
        height: root.clientHeight,
        stageLeft: stage.offsetLeft,
        stageTop: stage.offsetTop,
        stageWidth: stage.clientWidth,
      };
      if (next.stageWidth === 0) return;
      setSpace((now) => (JSON.stringify(now) === JSON.stringify(next) ? now : next));
    });
    observer.observe(root);
    observer.observe(stage);
    return () => observer.disconnect();
  }, []);

  // After the opening, the keyboard starts at Poseidon. A card takes the focus itself.
  useEffect(() => {
    if (isReady && focus === 'everyone') {
      peopleRef.current.get('poseidon')?.focus({ preventScroll: true });
    }
  }, [isReady, focus]);

  useEffect(() => {
    if (!isReady || !openId) return;
    peopleRef.current.get(openId)?.scrollIntoView({
      block: 'nearest',
      behavior: reducedMotion() ? 'auto' : 'smooth',
    });
  }, [isReady, openId]);

  useEffect(() => {
    if (!openId) return;
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.preventDefault(); // Closes only the card. The next Escape closes the dialog.
        closeCard();
      }
      if (event.key === 'ArrowRight') step(1);
      if (event.key === 'ArrowLeft') step(-1);
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  });

  function closeCard() {
    if (openId) peopleRef.current.get(openId)?.focus({ preventScroll: true });
    setOpenId(null);
  }

  /** Opens the person `by` places further on. After the last comes the first. */
  function step(by: 1 | -1) {
    if (!openId) return;
    const index = RELATIVE_IDS.indexOf(openId) + by + RELATIVE_IDS.length;
    setOpenId(RELATIVE_IDS[index % RELATIVE_IDS.length] ?? null);
  }

  const route = openId ? routeToPoseidon(openId) : [];
  const lit = openId ? litWith(openId) : null;

  function personClass(id: RelativeId, canFly: boolean) {
    const isFlying = canFly && reached('flight') && !reached('tree');
    return [
      'family-person',
      id === 'poseidon' && 'family-person--poseidon',
      id === openId && 'family-person--open',
      lit && !lit.has(id) && 'family-person--dimmed',
      isFlying && 'family-person--flying',
      !isFlying && !reached(arrivalOf(id)) && 'family-person--waiting',
    ]
      .filter(Boolean)
      .join(' ');
  }

  // The lit lines come last, so they lie on top of the dimmed ones.
  const lines = [...(layout?.lines ?? [])].sort(
    (a, b) => Number(route.includes(a.id)) - Number(route.includes(b.id)),
  );
  /** Every line is drawn twice: a thin one, and a wide faint one that makes it glow. */
  const drawLines = (layer: 'glow' | 'core') => (
    <g className={`family-tree__${layer}`}>
      {lines.map(({ id, colour, d }) => {
        const state = !reached(arrivalOf(id))
          ? 'waiting'
          : openId && (route.includes(id) ? 'lit' : 'dimmed');
        return (
          <path
            key={id}
            d={d}
            pathLength={1}
            className={state ? `family-line--${state}` : undefined}
            style={{ '--line-colour': colour } as CSSProperties}
          />
        );
      })}
    </g>
  );

  const openSpot = openId && layout?.spots[openId];
  const isOpenOnTheRight =
    openSpot && space && openSpot.left + openSpot.width / 2 > space.stageWidth * 0.52;

  return (
    <div ref={rootRef} className="family-tree">
      <div className="family-tree__scroll" inert={!isReady}>
        <header className="family-tree__header">
          <h2 className="family-tree__title">{FAMILY_TREE_COPY.title}</h2>
          <p className="family-tree__hint">{FAMILY_TREE_COPY.hint[mode]}</p>
        </header>

        <div
          ref={stageRef}
          className="family-tree__stage"
          style={{ height: layout?.height }}
          onClick={(event) => {
            if (event.target === event.currentTarget) closeCard();
          }}
        >
          <svg className="family-tree__lines" aria-hidden="true">
            {drawLines('glow')}
            {drawLines('core')}
            {!reducedMotion() && (
              <g className="family-tree__flow">
                {lines
                  .filter(({ id }) => route.includes(id))
                  .map(({ id, d }) => (
                    <path key={id} d={d} pathLength={1} />
                  ))}
              </g>
            )}
          </svg>

          {space &&
            layout &&
            RELATIVE_IDS.map((id) => {
              const { name, relation, colour } = RELATIVES[id];
              const spot = layout.spots[id];
              const flight = flightFrom(id, spot, space);
              return (
                <button
                  key={id}
                  ref={(button) => {
                    if (button) peopleRef.current.set(id, button);
                    else peopleRef.current.delete(id);
                  }}
                  type="button"
                  className={personClass(id, flight !== undefined)}
                  style={
                    {
                      ...spot,
                      '--relative-colour': colour,
                      '--flight-from': flight,
                    } as CSSProperties
                  }
                  onClick={() => setOpenId(id)}
                >
                  <span className="family-person__portrait">
                    <img src={portraitOf(id)} alt="" />
                  </span>
                  <span className="family-person__name">{name}</span>
                  <span className="family-person__relation">{relation}</span>
                </button>
              );
            })}
        </div>
      </div>

      {!reached('tree') && (
        <FamilyTreeIntro
          frame={space && framePicture(space)}
          isLit={reached('light')}
          isLeaving={reached('flight')}
          onReady={start}
        />
      )}

      {isReady && openId && (
        <FamilyTreeCard
          id={openId}
          mode={mode}
          side={isOpenOnTheRight ? 'left' : 'right'}
          onChoose={setOpenId}
          onStep={step}
          onClose={closeCard}
        />
      )}
    </div>
  );
}
