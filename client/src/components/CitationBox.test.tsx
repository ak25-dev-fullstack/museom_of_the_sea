// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mapReplyCitations } from '../hooks/useMuseum';
import CitationBox from './CitationBox';

function renderBox(entryName: string, topic: string, sources: string[]) {
  const citations = mapReplyCitations({ entryId: 'entry', entryName, topic, sources }, 'learning');
  return render(<CitationBox id="citations-1" citations={citations ?? []} />);
}

describe('CitationBox', () => {
  beforeEach(() => {
    Element.prototype.scrollIntoView = vi.fn();
  });
  afterEach(cleanup);

  it('shows the title and topic once, then every source', () => {
    renderBox('The Mariana Trench', 'Deep-Sea Exploration', ['NOAA', 'National Geographic']);

    // getByText fails when the text is there more than once.
    expect(screen.getByText('The Mariana Trench')).toBeInTheDocument();
    expect(screen.getByText('Deep-Sea Exploration')).toBeInTheDocument();
    expect(screen.getAllByRole('listitem').map((item) => item.textContent)).toEqual([
      'NOAA',
      'National Geographic',
    ]);
  });

  it('shows no quotation marks', () => {
    const { container } = renderBox('The Mariana Trench', 'Deep-Sea Exploration', ['NOAA']);

    expect(container.textContent).not.toMatch(/["“”]/);
  });
});
