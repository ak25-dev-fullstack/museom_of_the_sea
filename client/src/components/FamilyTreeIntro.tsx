import type { CSSProperties } from 'react';
import { FAMILY_PICTURE } from '../content/familyTree';
import type { PictureFrame } from './familyTreeLayout';
import './FamilyTreeIntro.css';

export interface FamilyTreeIntroProps {
  /** Where the picture goes, or null until the screen has been measured. */
  frame: PictureFrame | null;
  /** The light has started to spread from Poseidon to the others. */
  isLit: boolean;
  /** The gods are flying to the tree, so the picture fades away behind them. */
  isLeaving: boolean;
  /** Called when the picture has loaded, or cannot be. */
  onReady: () => void;
}

/** Falling rain: where each drop is, how long it falls and how far along it starts. */
const RAIN: readonly CSSProperties[] = Array.from({ length: 22 }, (_, i) => ({
  left: `${(i * 47 + 13) % 100}%`,
  animationDuration: `${0.75 + ((i * 37) % 50) / 90}s`,
  animationDelay: `-${(i * 0.31) % 1.4}s`,
}));

/** The opening picture: the whole family in the dark, with only Poseidon lit. Decorative. */
export default function FamilyTreeIntro({
  frame,
  isLit,
  isLeaving,
  onReady,
}: FamilyTreeIntroProps) {
  const classes = [
    'family-intro',
    isLit && 'family-intro--lit',
    isLeaving && 'family-intro--leaving',
  ];
  return (
    <div className={classes.filter(Boolean).join(' ')} aria-hidden="true">
      {frame && (
        <>
          <img
            className="family-intro__picture"
            src={FAMILY_PICTURE}
            alt=""
            style={{ left: frame.left, top: frame.top, width: frame.width }}
            onLoad={onReady}
            onError={onReady}
          />
          <div
            className="family-intro__dark"
            style={
              {
                '--light-x': `${frame.light.x}px`,
                '--light-y': `${frame.light.y}px`,
                '--light-radius': `${frame.light.radius}px`,
              } as CSSProperties
            }
          />
          <div className="family-intro__rain">
            {RAIN.map((drop, i) => (
              <span key={i} style={drop} />
            ))}
          </div>
        </>
      )}
    </div>
  );
}
