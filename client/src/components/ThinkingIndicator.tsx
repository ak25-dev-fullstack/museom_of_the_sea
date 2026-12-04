import Trident from './icons/Trident';

export default function ThinkingIndicator() {
  return (
    <div className="thinking-row" role="status" aria-live="polite">
      <div className="thinking-avatar">
        <Trident size={18} />
      </div>

      <div className="thinking-content">
        <span className="thinking-label">Poseiden is contemplating</span>
        <span className="thinking-dots" aria-hidden="true">
          <span className="thinking-dot" />
          <span className="thinking-dot" />
          <span className="thinking-dot" />
        </span>
      </div>
    </div>
  );
}
