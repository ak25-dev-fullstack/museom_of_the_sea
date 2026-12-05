/**
 * @module FactCard
 *
 * One historical event from the research data, shown under the guide's reply,
 * in the journal and on the ending card. Facts are shown word for word with
 * their sources, so the visitor can always tell history from the guide's myth.
 */
import type { Fact } from '@museum/shared';

interface FactCardProps {
  fact: Fact;
  /** Start with the details (impact, climate link, notes, sources) open. */
  open?: boolean;
}

/**
 * Renders an event: its title, when and where, what happened, and a details
 * section with the human impact, the climate link as stated by the source,
 * notes and the source links.
 *
 * @param props - The component props.
 * @returns The fact card.
 */
export default function FactCard({ fact, open = false }: FactCardProps) {
  return (
    <article className="fact-card" aria-label={`Historical record: ${fact.event}`}>
      <header className="fact-card-header">
        <span className="kind-badge kind-badge-history">Historical record</span>
        <span className="fact-card-id">{fact.eventId}</span>
      </header>
      <h3 className="fact-card-title">{fact.event}</h3>
      <p className="fact-card-meta">
        {fact.date} · {fact.location}
        {fact.region && fact.region !== fact.location ? ` (${fact.region})` : ''}
      </p>
      <p className="fact-card-text">{fact.whatHappened}</p>

      <details className="fact-card-details" open={open}>
        <summary>Impact, climate link and sources</summary>
        <dl>
          {fact.humanImpact && (
            <>
              <dt>Human impact</dt>
              <dd>{fact.humanImpact}</dd>
            </>
          )}
          <dt>Climate link (as stated by the source)</dt>
          <dd>{fact.climateLink ?? 'The source states none.'}</dd>
          {fact.notes && (
            <>
              <dt>Notes</dt>
              <dd>{fact.notes}</dd>
            </>
          )}
          <dt>{fact.sources.length === 1 ? 'Source' : 'Sources'}</dt>
          <dd>
            <ul className="fact-card-sources">
              {fact.sources.map((source) => (
                <li key={source.url}>
                  <a href={source.url} target="_blank" rel="noopener noreferrer">
                    {source.publisher}
                  </a>{' '}
                  <span className="fact-card-source-type">({source.type})</span>
                </li>
              ))}
            </ul>
          </dd>
        </dl>
      </details>
    </article>
  );
}
