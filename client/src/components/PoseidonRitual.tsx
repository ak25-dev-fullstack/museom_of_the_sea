import { useEffect, useRef } from 'react';
import { WRATH_BLACKOUT_HEADLINE_LINES, type OfferingItem } from '../content/tributes';
import './PoseidonRitual.css';

interface OfferingShelfProps {
  offerings: OfferingItem[];
  wrathMode: boolean;
  onSelectOffering: (offering: OfferingItem) => void;
}

export function OfferingShelf({ offerings, wrathMode, onSelectOffering }: OfferingShelfProps) {
  return (
    <div
      className={`instream-ritual-shelf ${wrathMode ? 'ritual-wrath-mode' : ''}`}
      role="region"
      aria-label={wrathMode ? 'Full Wrath of the Deep' : 'Sacred Offerings to the Earth-Shaker'}
    >
      <div className="ritual-kicker-row" aria-hidden="true">
        <span className="ritual-kicker-line" />
        <span className="ritual-kicker-text">
          {wrathMode ? 'DIVINE WRATH · CHOOSE AN OFFERING' : 'SACRED OFFERINGS TO CALM THE SEAS'}
        </span>
        <span className="ritual-kicker-line" />
      </div>

      <div className="ritual-chips-row" role="group" aria-label="Altar Offerings">
        {offerings.map((item, index) => (
          <button
            key={item.id}
            type="button"
            className={`ritual-chip-btn btn-interactive tier-${item.tier}`}
            onClick={() => onSelectOffering(item)}
            title={
              item.tier === 'forbidden'
                ? `Offer ${item.label} to the Earth-Shaker at your peril`
                : `Consecrate ${item.label} to the Earth-Shaker`
            }
            autoFocus={index === 0}
          >
            <span className="ritual-chip-icon" aria-hidden="true">
              {item.icon}
            </span>
            <span className="ritual-chip-name">{item.label}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

export function ConsecrationShelf({ offering }: { offering: OfferingItem }) {
  return (
    <div className="consecration-shelf" aria-hidden="true">
      <div className="ritual-kicker-row">
        <span className="ritual-kicker-line" />
        <span className="ritual-kicker-text">THE DEEP RECEIVES YOUR GIFT</span>
        <span className="ritual-kicker-line" />
      </div>
      <div className="ritual-chips-row">
        <span className={`consecration-chip tier-${offering.tier}`}>
          <span className="consecration-chip-icon" aria-hidden="true">
            {offering.icon}
          </span>
          <span className="consecration-chip-name">{offering.label}</span>
        </span>
      </div>
    </div>
  );
}

export function WrathBlackout() {
  const blackoutRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    blackoutRef.current?.focus();
  }, []);

  return (
    <div
      ref={blackoutRef}
      className="wrath-blackout"
      role="alert"
      aria-live="assertive"
      aria-atomic="true"
      tabIndex={-1}
    >
      <p className="wrath-blackout-headline">
        {WRATH_BLACKOUT_HEADLINE_LINES.map((line) => (
          <span key={line}>{line}</span>
        ))}
      </p>
    </div>
  );
}
