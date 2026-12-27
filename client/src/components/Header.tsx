/**
 * @module Header
 *
 * The brand in the top-left corner. The sound and New Audience (start again)
 * buttons in the top-right corner.
 */
import ResetArrow from './icons/ResetArrow';
import Speaker from './icons/Speaker';
import Trident from './icons/Trident';
import './Header.css';

interface NavProps {
  /** Starts a new visit. The button is hidden when this is not given (e.g. on the intro). */
  onNewAudience?: () => void;
  /** Whether the storm can be heard. */
  soundOn?: boolean;
  /** Turns the storm sounds on or off. The button is hidden when this is not given. */
  onToggleSound?: () => void;
}

/**
 * Renders the top navigation.
 *
 * @param props - The component props.
 * @returns The header.
 */
export default function Nav({ onNewAudience, soundOn = false, onToggleSound }: NavProps) {
  return (
    <header className="top-nav">
      <div className="top-corner-left">
        <div className="top-brand-watermark">
          <Trident size={20} className="brand-trident-icon" />
          <span className="brand-title">Museum of the Sea</span>
        </div>
      </div>

      <div className="top-corner-right">
        {onToggleSound && (
          <button
            type="button"
            className="ghost-action-btn ghost-action-btn--still"
            onClick={onToggleSound}
            aria-label="Storm sounds"
            aria-pressed={soundOn}
            title={soundOn ? 'Turn storm sounds off' : 'Turn storm sounds on'}
          >
            <Speaker size={16} isOn={soundOn} className="ghost-action-icon" />
            <span className="btn-hover-label" aria-hidden="true">
              Storm sounds
            </span>
          </button>
        )}
        <button
          type="button"
          className="ghost-action-btn"
          onClick={onNewAudience}
          aria-label="New Audience (Reset conversation)"
          title="New Audience"
        >
          <ResetArrow size={16} className="ghost-action-icon" />
          <span className="btn-hover-label" aria-hidden="true">
            New Audience
          </span>
        </button>
      </div>
    </header>
  );
}
