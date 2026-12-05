import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { makeFact } from '../test/fixtures';
import FactCard from './FactCard';

describe('FactCard', () => {
  it('labels the fact as history and links every source safely', () => {
    render(
      <FactCard
        fact={makeFact({
          sources: [
            { publisher: 'NOAA', url: 'https://example.org/a', type: 'Government' },
            { publisher: 'BBC', url: 'https://example.org/b', type: 'News media' },
          ],
        })}
      />,
    );

    expect(screen.getByText('Historical record')).toBeInTheDocument();
    const links = screen.getAllByRole('link');
    expect(links).toHaveLength(2);
    for (const link of links) {
      expect(link).toHaveAttribute('target', '_blank');
      expect(link).toHaveAttribute('rel', 'noopener noreferrer');
    }
  });

  it('says so when the source states no climate link, and hides empty fields', () => {
    render(<FactCard fact={makeFact({ climateLink: null, humanImpact: null, notes: null })} />);

    expect(screen.getByText('The source states none.')).toBeInTheDocument();
    expect(screen.queryByText('Human impact')).not.toBeInTheDocument();
    expect(screen.queryByText('Notes')).not.toBeInTheDocument();
  });
});
