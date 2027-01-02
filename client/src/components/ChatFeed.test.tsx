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
    vi.restoreAllMocks();
  });

  /** jsdom has no layout, so this places every message: how far down it starts, and its height. */
  function placeMessages(top: number, height: number) {
    vi.spyOn(HTMLElement.prototype, 'offsetTop', 'get').mockImplementation(function (
      this: HTMLElement,
    ) {
      return this.classList.contains('message-row') ? top : 0;
    });
    vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(height);
  }

  /** A reply that is appearing word by word, in a feed whose end is at 1500. */
  function speak() {
    placeMessages(1900, 100);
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

  it('stops at the start of a reply that is too tall to show whole', () => {
    const { scroller, setHeight } = speak();
    placeMessages(1900, 900);
    setHeight(2900);
    pass();
    // 24px above the reply, which is clear of the fade.
    expect(scroller.scrollTop).toBe(1876);
  });

  describe('when a message arrives', () => {
    const asked = messages.slice(0, 1);
    const scrollTo = vi.fn();

    /** A feed whose end is at 1500, waiting for a reply that starts at `top`. */
    function wait(top: number, height: number) {
      placeMessages(top, height);
      const feed = (props: Partial<Parameters<typeof ChatFeed>[0]>) => (
        <div className="visit__scroll">
          <ChatFeed messages={asked} {...props} />
        </div>
      );
      const { container, rerender } = render(feed({ isThinking: true }));
      const scroller = container.firstElementChild as HTMLElement;
      Object.defineProperty(scroller, 'scrollHeight', { value: 2000 });
      Object.defineProperty(scroller, 'clientHeight', { value: 500 });
      scroller.scrollTo = scrollTo;
      const scrollBy = (to: number) => {
        scroller.scrollTop = to;
        fireEvent.scroll(scroller);
      };
      scrollBy(1000);
      scrollTo.mockClear();
      return { show: (props: Parameters<typeof feed>[0]) => rerender(feed(props)), scrollBy };
    }

    it('shows the start of a long reply', () => {
      const { show } = wait(1200, 800);
      show({ messages });
      expect(scrollTo).toHaveBeenLastCalledWith(expect.objectContaining({ top: 1176 }));
    });

    it('shows the end of a short reply', () => {
      const { show } = wait(1850, 100);
      show({ messages });
      expect(scrollTo).toHaveBeenLastCalledWith(expect.objectContaining({ top: 1500 }));
    });

    it('stays with a visitor who is reading earlier messages, until they ask again', () => {
      const { show, scrollBy } = wait(1200, 800);
      scrollBy(400);
      show({ messages });
      expect(scrollTo).not.toHaveBeenCalled();

      const next: ChatMessage = { id: '3', sender: 'user', text: 'And Triton?', timestamp: 3 };
      show({ messages: [...messages, next], isThinking: true });
      expect(scrollTo).toHaveBeenLastCalledWith(expect.objectContaining({ top: 1500 }));
    });

    it('goes back up to the start when a better answer replaces a long reply', () => {
      const { show, scrollBy } = wait(1200, 800);
      show({ messages });
      show({ messages, isThinking: true });
      scrollBy(1500);
      const better: ChatMessage = { ...messages[1]!, id: '2-again' };
      show({ messages: [...asked, better] });
      expect(scrollTo).toHaveBeenLastCalledWith(expect.objectContaining({ top: 1176 }));
    });

    it('shows his answer to a forbidden offering, even after scrolling up', () => {
      const { show, scrollBy } = wait(1200, 800);
      show({ messages, isLocked: true });
      scrollBy(400);
      scrollTo.mockClear();
      const rebuke: ChatMessage = { id: '3', sender: 'poseidon', text: 'You dare?', timestamp: 3 };
      show({ messages: [...messages, rebuke], isLocked: true, isWrathBlackout: true });
      expect(scrollTo).toHaveBeenLastCalledWith(expect.objectContaining({ top: 1176 }));
    });

    it('does not move a visitor who is part way down a long reply when a lockout ends', () => {
      const { show, scrollBy } = wait(1200, 800);
      show({ messages, isLocked: true });
      scrollBy(1300);
      scrollTo.mockClear();
      show({ messages });
      expect(scrollTo).not.toHaveBeenCalled();
    });
  });
});
