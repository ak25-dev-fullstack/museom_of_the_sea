import type { ChatCitation } from '../types/museumOfTheSea';
import './CitationBox.css';

interface CitationBoxProps {
  id: string;
  citations: ChatCitation[];
}

export default function CitationBox({ id, citations }: CitationBoxProps) {
  return (
    <div id={id} className="citation-box" role="region" aria-label="Source citations">
      <p className="citation-heading">Sources</p>

      <ul className="citation-list">
        {citations.map((citation) => (
          <li key={citation.id} className="citation-item">
            <div className="citation-meta">
              <strong className="citation-title">{citation.title}</strong>
              <span className="citation-source">{citation.source}</span>
            </div>
            <p className="citation-snippet">"{citation.snippet}"</p>
          </li>
        ))}
      </ul>
    </div>
  );
}
