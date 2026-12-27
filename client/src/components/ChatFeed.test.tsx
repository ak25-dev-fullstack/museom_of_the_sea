// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import type { ChatMessage } from '../types/museumOfTheSea';
import ChatFeed from './ChatFeed';

const messages: ChatMessage[] = [
  { id: '1', sender: 'user', text: 'Who is Medusa?', timestamp: 1 },
  { id: '2', sender: 'poseidon', text: 'A mortal the poets argue over.', timestamp: 2 },
];

describe('ChatFeed announcements', () => {
  afterEach(cleanup);

  it('announces each sender and the thinking state from the message list', () => {
    render(<ChatFeed messages={messages} isThinking />);

    const log = screen.getByRole('log');
    expect(log).toHaveAttribute('aria-live', 'polite');
    expect(log).toHaveTextContent('Visitor: Who is Medusa?');
    // An exact match, so "Poseidon is contemplating" does not count as his name.
    expect(within(log).getByText('Poseidon')).toBeInTheDocument();
    expect(log).toHaveTextContent('Poseidon is contemplating');
  });
});
