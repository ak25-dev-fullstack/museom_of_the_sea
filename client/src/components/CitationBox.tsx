import type { ChatCitation } from '../types/museumOfTheSea';

interface CitationBoxProps {
  id: string;
  /** The sources of one answer. They all share the same title and topic. */
  citations: ChatCitation[];
}

export default function CitationBox({ id, citations }: CitationBoxProps) {
  const entry = citations[0];
  if (!entry) return null;

  return (
    <div id={id} className="citation-box" role="region" aria-label="Source citations">
      <p className="citation-heading">Sources</p>

      <div className="citation-meta">
        <strong className="citation-title">{entry.title}</strong>
        <span className="citation-topic">{entry.topic}</span>
      </div>

      <ul className="citation-list">
        {citations.map((citation) => (
          <li key={citation.id} className="citation-item">
            {citation.source}
          </li>
        ))}
      </ul>
    </div>
  );
}
