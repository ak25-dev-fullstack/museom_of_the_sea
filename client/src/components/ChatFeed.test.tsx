// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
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
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  /** A reply that is appearing word by word, in a feed whose end is at 1500. */
  function speak() {
    const spoken: ChatMessage[] = [
      { id: '1', sender: 'poseidon', text: 'word '.repeat(40), timestamp: 1, isSpoken: true },
    ];
    const { container } = render(
      <div className="visit__scroll">
        <ChatFeed messages={spoken} />
      </div>,
    );
    const scroller = container.firstElementChild as HTMLElement;
    const setHeight = (value: number) =>
      Object.defineProperty(scroller, 'scrollHeight', { value, configurable: true });
    Object.defineProperty(scroller, 'clientHeight', { value: 500 });
    setHeight(2000);
    const scrollTo = (top: number) => {
      scroller.scrollTop = top;
      fireEvent.scroll(scroller);
    };
    scrollTo(1500);
    return { scroller, setHeight, scrollTo };
  }

  const pass = () => act(() => vi.advanceTimersByTime(500));

  it('follows a reply as it gets longer', () => {
    const { scroller, setHeight } = speak();
    setHeight(2100);
    pass();
    expect(scroller.scrollTop).toBe(1600);
  });

  it('never pulls the page back up', () => {
    const { scroller, scrollTo } = speak();
    // Past the end, as when a trackpad bounces.
    scrollTo(1530);
    pass();
    expect(scroller.scrollTop).toBe(1530);
  });

  it('stays where the visitor scrolls up to, and follows again from the end', () => {
    const { scroller, setHeight, scrollTo } = speak();
    scrollTo(1480);
    setHeight(2100);
    pass();
    expect(scroller.scrollTop).toBe(1480);

    scrollTo(1600);
    setHeight(2200);
    pass();
    expect(scroller.scrollTop).toBe(1700);
  });
});
