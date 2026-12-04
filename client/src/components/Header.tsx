import ResetArrow from './icons/ResetArrow';
import Trident from './icons/Trident';

interface NavProps {
  onNewAudience?: () => void;
}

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
