import type { ChatMessage } from '../types/poseiden';
import MessageBubble from './MessageBubble';

interface ChatFeedProps {
    messages: ChatMessage[];
    onCopy?: (text: string) => void;
}

export default function ChatFeed({ messages, onCopy }: ChatFeedProps) {
    return (
        <main className="chat-feed-wrapper">
            <div
                className="chat-feed"
                role="log"
                aria-live="polite"
                aria-label="Conversation with Poseidon"
            >
                {messages.map((message) => (
                    <MessageBubble key={message.id} message={message} onCopy={onCopy} />           
                ))}
            </div>
        </main>
    );
}