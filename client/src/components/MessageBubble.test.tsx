// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import MessageBubble from './MessageBubble';

describe('MessageBubble edit box', () => {
  afterEach(cleanup);

  it('stops at the 500 characters the server accepts', async () => {
    const onEdit = vi.fn();
    render(
      <MessageBubble
        message={{ id: '1', sender: 'user', text: 'Who is Medusa?', timestamp: 1 }}
        onEdit={onEdit}
      />,
    );

    await userEvent.click(screen.getByRole('button', { name: 'Edit message' }));
    await userEvent.clear(screen.getByRole('textbox'));
    await userEvent.paste('a'.repeat(600));
    await userEvent.click(screen.getByRole('button', { name: 'Save and Resend' }));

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
