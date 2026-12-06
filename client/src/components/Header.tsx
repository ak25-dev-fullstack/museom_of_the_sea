/**
 * @module Header
 *
 * The brand in the top-left corner and the New Audience (start again) button
 * in the top-right corner.
 */
import ResetArrow from './icons/ResetArrow';
import Trident from './icons/Trident';
import './Header.css';

interface NavProps {
  /** Starts a new visit. The button is hidden when this is not given (e.g. on the intro). */
  onNewAudience?: () => void;
}

/**
 * Renders the top navigation.
 *
 * @param props - The component props.
 * @returns The header.
 */
export default function Nav({ onNewAudience }: NavProps) {
  return (
    <header className="top-nav">
      <div className="top-corner-left">
        <div className="top-brand-watermark">
          <Trident size={20} className="brand-trident-icon" />
          <span className="brand-title">Museum of the Sea</span>
        </div>
      </div>

      <div className="top-corner-right">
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
