// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import type { ChatMessage } from '../types/museumOfTheSea';
import MessageBubble from './MessageBubble';

const reply: ChatMessage = {
  id: '1',
  sender: 'poseidon',
  text: 'Odysseus. He blinded my son.',
  timestamp: 1,
  mode: 'immersion',
  kind: 'answer',
};

describe('WantedPoster', () => {
  afterEach(cleanup);

  it('hangs above the reply that comes with it', () => {
    render(<MessageBubble message={{ ...reply, animation: 'wantedPoster' }} />);

    const poster = screen.getByRole('figure', { name: 'Wanted poster' });
    expect(poster).toHaveTextContent('WantedOdysseusfor blinding my son Polyphemus.');
    const text = screen.getByText(reply.text);
    expect(poster.compareDocumentPosition(text)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  });

  it('stays away from every other reply', () => {
    render(<MessageBubble message={reply} />);
    expect(screen.queryByRole('figure')).not.toBeInTheDocument();
  });
});
