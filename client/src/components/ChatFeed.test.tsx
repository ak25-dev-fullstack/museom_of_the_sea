// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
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

describe('ChatFeed scrolling', () => {
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    Reflect.deleteProperty(Element.prototype, 'scrollIntoView');
  });

  it('follows a reply as it appears, until the visitor scrolls up', () => {
    vi.useFakeTimers();
    const scrollIntoView = vi.fn();
    Element.prototype.scrollIntoView = scrollIntoView;
    const spoken: ChatMessage[] = [
      { id: '1', sender: 'poseidon', text: 'word '.repeat(40), timestamp: 1, isSpoken: true },
    ];
    const { container } = render(
      <div className="visit__scroll">
        <ChatFeed messages={spoken} />
      </div>,
    );
    const scroller = container.firstElementChild as HTMLElement;
    Object.defineProperties(scroller, {
      scrollHeight: { value: 2000 },
      clientHeight: { value: 500 },
    });
    scroller.scrollTop = 1500;
    fireEvent.scroll(scroller);

    scrollIntoView.mockClear();
    act(() => vi.advanceTimersByTime(500));
    expect(scrollIntoView).toHaveBeenCalled();

    scroller.scrollTop = 1000;
    fireEvent.scroll(scroller);
    scrollIntoView.mockClear();
    act(() => vi.advanceTimersByTime(500));
    expect(scrollIntoView).not.toHaveBeenCalled();
  });
});
