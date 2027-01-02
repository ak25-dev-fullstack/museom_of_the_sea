// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import MessageBubble from './MessageBubble';

describe('MessageBubble edit box', () => {
  afterEach(cleanup);

  it('keeps an edit that is too long, and says why it cannot be sent', async () => {
    const onEdit = vi.fn();
    render(
      <MessageBubble
        message={{ id: '1', sender: 'user', text: 'Who is Medusa?', timestamp: 1 }}
        onEdit={onEdit}
      />,
    );

    await userEvent.click(screen.getByRole('button', { name: 'Edit message' }));
    const input = screen.getByRole('textbox');
    const save = screen.getByRole('button', { name: 'Save and Resend' });
    await userEvent.clear(input);
    await userEvent.paste('a'.repeat(501));
    expect(save).toBeDisabled();
    expect(input).toHaveAccessibleDescription('Too long to send: 501 of 500 characters.');

    await userEvent.keyboard('{Backspace}');
    expect(screen.getByText('0 characters left')).toBeVisible();
    await userEvent.click(save);
    expect(onEdit).toHaveBeenCalledWith('1', 'a'.repeat(500));
  });
});

describe('MessageBubble care reply', () => {
  afterEach(cleanup);

  const text = 'Call 999 now. You can talk to Samaritans, free, on 116 123.';

  it.each(['learning', 'immersion'] as const)('is plain, with no buttons, in %s mode', (mode) => {
    const { container } = render(
      <MessageBubble
        message={{ id: '1', sender: 'poseidon', text, timestamp: 1, mode, kind: 'care' }}
      />,
    );

    expect(container.querySelector('.care-reply-text')).toHaveTextContent(text);
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
    // This class carries the entry animation.
    expect(container.querySelector('.poseidon-node-message')).not.toBeInTheDocument();
  });

  it('makes each phone number stand out', () => {
    render(
      <MessageBubble message={{ id: '1', sender: 'poseidon', text, timestamp: 1, kind: 'care' }} />,
    );

    expect(screen.getByText('999').tagName).toBe('STRONG');
    expect(screen.getByText('116 123').tagName).toBe('STRONG');
  });
});

describe('MessageBubble family tree', () => {
  afterEach(cleanup);

  const reply = { id: '1', sender: 'poseidon', text: 'My niece.', timestamp: 1 } as const;

  it('offers the whole tree, in the words of each mode', async () => {
    const onOpen = vi.fn();
    const { rerender } = render(
      <MessageBubble
        message={{ ...reply, mode: 'immersion', familyTree: 'everyone' }}
        onOpenFamilyTree={onOpen}
      />,
    );
    await userEvent.click(screen.getByRole('button', { name: 'See my family' }));
    expect(onOpen).toHaveBeenCalledWith('everyone');

    rerender(
      <MessageBubble
        message={{ ...reply, mode: 'learning', familyTree: 'everyone' }}
        onOpenFamilyTree={onOpen}
      />,
    );
    expect(screen.getByRole('button', { name: 'See Poseidon’s family tree' })).toBeInTheDocument();
  });

  it('offers the tree opened on one relative', async () => {
    const onOpen = vi.fn();
    render(
      <MessageBubble message={{ ...reply, familyTree: 'athena' }} onOpenFamilyTree={onOpen} />,
    );
    await userEvent.click(screen.getByRole('button', { name: 'See Athena in the family tree' }));
    expect(onOpen).toHaveBeenCalledWith('athena');
  });

  it('offers nothing with any other reply (guard)', () => {
    render(<MessageBubble message={reply} onOpenFamilyTree={vi.fn()} />);
    expect(screen.queryByRole('button', { name: /family/i })).not.toBeInTheDocument();
  });
});

describe('MessageBubble sources', () => {
  const scrollIntoView = vi.fn();

  beforeEach(() => {
    scrollIntoView.mockClear();
    Element.prototype.scrollIntoView = scrollIntoView;
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  function renderReply(sources: string[]) {
    const { container } = render(
      <div className="visit__scroll">
        <MessageBubble
          message={{
            id: '1',
            sender: 'poseidon',
            text: 'The deepest trench.',
            timestamp: 1,
            mode: 'learning',
            citations: sources.map((source) => ({
              id: source,
              title: 'The Mariana Trench',
              topic: 'Deep-Sea Exploration',
              source,
            })),
          }}
        />
      </div>,
    );
    return container.firstElementChild as HTMLElement;
  }

  it('says how many sources there are', () => {
    renderReply(['NOAA', 'National Geographic']);
    expect(screen.getByRole('button', { name: 'Sources (2)' })).toHaveAttribute(
      'aria-expanded',
      'false',
    );
  });

  it('has no button without sources', () => {
    renderReply([]);
    expect(screen.queryByRole('button', { name: /sources/i })).not.toBeInTheDocument();
  });

  it('brings the sources into view when they open', async () => {
    renderReply(['NOAA']);
    expect(scrollIntoView).not.toHaveBeenCalled();

    await userEvent.click(screen.getByRole('button', { name: 'Sources (1)' }));
    expect(scrollIntoView.mock.contexts).toEqual([
      screen.getByRole('region', { name: 'Source citations' }),
    ]);
  });

  it('goes back to what the visitor was reading when they close', async () => {
    const scroller = renderReply(['NOAA']);
    const button = screen.getByRole('button', { name: 'Sources (1)' });
    // jsdom has no layout. The button is 1000px down, and the open sources push it 300px lower.
    vi.spyOn(button, 'getBoundingClientRect').mockImplementation(() => {
      const pushed = screen.queryByRole('region', { name: 'Source citations' }) ? 300 : 0;
      return new DOMRect(0, 1000 + pushed - scroller.scrollTop, 100, 44);
    });
    scroller.scrollTop = 600;

    await userEvent.click(button);
    scroller.scrollTop = 950;
    await userEvent.click(button);

    expect(screen.queryByRole('region', { name: 'Source citations' })).not.toBeInTheDocument();
    expect(scroller.scrollTop).toBe(600);
  });
});
