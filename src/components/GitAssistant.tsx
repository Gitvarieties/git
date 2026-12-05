import React, { useEffect, useRef, useState } from 'react';
import { Bot, Send, X } from 'lucide-react';
import {
  DEFAULT_STORE_SETTINGS,
  type Product,
  type StoreSettings,
} from '../types';
import { WhatsAppIcon } from './SocialIcons';

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
}

interface GitAssistantProps {
  products: Product[];
  storeSettings?: StoreSettings;
}

const QUICK_PROMPTS = [
  'Product prices & categories',
  'Nationwide delivery options',
  'Shop address & phone',
  'How do I track my order?',
  'How to order',
];

export function GitAssistant({
  products,
  storeSettings = DEFAULT_STORE_SETTINGS,
}: GitAssistantProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'git-greeting',
      role: 'assistant',
      text: "Hi, I'm Git, your shopping assistant. How can I help you?",
    },
  ]);

  const endRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (isOpen) {
      endRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, isOpen]);

  const sendMessage = async (textToSend: string) => {
    const trimmed = textToSend.trim();
    if (!trimmed || sending) return;

    const userMsg: ChatMessage = {
      id: `user-${Date.now()}`,
      role: 'user',
      text: trimmed,
    };

    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setInput('');
    setSending(true);
    setErrorMsg(null);

    try {
      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: trimmed,
          history: nextHistory.slice(-8).map((m) => ({
            role: m.role,
            text: m.text,
          })),
          catalog: products.map((p) => ({
            name: p.name,
            category: p.category,
            priceNgn: p.priceNgn,
            inStock: p.inStock,
          })),
        }),
      });

      const data = (await response.json()) as { reply?: string; error?: string };
      if (!response.ok || !data.reply) {
        throw new Error(
          data.error ||
            'Unable to reach Git right now. You can tap Chat on WhatsApp below.'
        );
      }

      setMessages((prev) => [
        ...prev,
        {
          id: `git-${Date.now()}`,
          role: 'assistant',
          text: data.reply as string,
        },
      ]);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Unable to reach Git right now. Please tap Chat on WhatsApp below.'
      );
    } finally {
      setSending(false);
    }
  };

  return (
    <>
      {/* Chat Window */}
      {isOpen && (
        <div
          role="dialog"
          aria-label="Git Shopping Assistant"
          className="fixed right-3 sm:right-5 bottom-36 z-50 w-[calc(100vw-1.5rem)] max-w-sm bg-white border border-[#E2D6EE] rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[68dvh]"
        >
          {/* Header */}
          <div className="px-4 py-3 bg-[#4C1D95] text-white flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-full bg-[#FCD34D] text-[#1E122B] flex items-center justify-center shrink-0">
                <Bot className="w-4 h-4" aria-hidden="true" />
              </div>
              <div>
                <h2 className="text-sm font-bold leading-tight">Git</h2>
                <p className="text-[11px] text-[#F4EFF8]/85">
                  {storeSettings.brandName}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setIsOpen(false)}
              className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 inline-flex items-center justify-center cursor-pointer"
              aria-label="Close Git assistant"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Messages */}
          <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-[#FAF8FB]">
            {messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex ${
                  msg.role === 'user' ? 'justify-end' : 'justify-start'
                }`}
              >
                <div
                  className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed whitespace-pre-line ${
                    msg.role === 'user'
                      ? 'bg-[#5B21B6] text-white rounded-br-xs'
                      : 'bg-white border border-[#E8DFF0] text-[#1E122B] rounded-bl-xs'
                  }`}
                >
                  {msg.text}
                </div>
              </div>
            ))}

            {sending && (
              <div className="flex justify-start">
                <div className="bg-white border border-[#E8DFF0] text-[#6B5B7E] rounded-2xl rounded-bl-xs px-3.5 py-2 text-xs">
                  Git is typing...
                </div>
              </div>
            )}

            {errorMsg && (
              <div
                role="alert"
                className="p-2.5 rounded-lg bg-[#FDF2F4] border border-[#F5C2C7] text-xs text-[#842029]"
              >
                {errorMsg}
              </div>
            )}

            <div ref={endRef} />
          </div>

          {/* Quick Prompts + WhatsApp Button */}
          <div className="px-3 pt-2.5 pb-2 bg-white border-t border-[#E8DFF0] space-y-2">
            <div className="flex flex-wrap gap-1.5">
              {QUICK_PROMPTS.map((q) => (
                <button
                  key={q}
                  type="button"
                  disabled={sending}
                  onClick={() => void sendMessage(q)}
                  className="px-2.5 py-1 text-[11px] font-medium bg-[#F4EFF8] text-[#4C1D95] hover:bg-[#E8DFF0] rounded-md transition-colors cursor-pointer whitespace-nowrap"
                >
                  {q}
                </button>
              ))}
            </div>

            <a
              href={storeSettings.whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full h-9 px-3 rounded-lg bg-[#15803D] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 hover:bg-[#166534] transition-colors"
            >
              <WhatsAppIcon className="w-3.5 h-3.5" />
              <span>Chat on WhatsApp ({storeSettings.whatsappNumberDisplay})</span>
            </a>
          </div>

          {/* Input Form */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void sendMessage(input);
            }}
            className="p-3 bg-white border-t border-[#E8DFF0] flex items-center gap-2"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask Git about prices, delivery..."
              aria-label="Ask Git a question"
              className="flex-1 h-10 px-3 text-sm bg-[#FAF8FB] border border-[#E2D6EE] rounded-lg focus:outline-none focus:border-[#5B21B6]"
            />
            <button
              type="submit"
              disabled={sending || !input.trim()}
              className="w-10 h-10 rounded-lg bg-[#5B21B6] text-white hover:bg-[#4C1D95] disabled:opacity-50 inline-flex items-center justify-center cursor-pointer shrink-0"
              aria-label="Send message to Git"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>
      )}

      {/* Floating Circular AI Assistant Button Named "Git" (above BottomNav on all pages) */}
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-label={isOpen ? 'Close Git shopping assistant' : 'Open Git shopping assistant'}
        className="fixed right-4 bottom-20 z-50 w-14 h-14 rounded-full bg-[#5B21B6] text-white border-2 border-[#FCD34D] shadow-xl hover:bg-[#4C1D95] transition-transform hover:scale-105 flex flex-col items-center justify-center cursor-pointer focus-visible:outline-2 focus-visible:outline-[#FCD34D]"
      >
        <Bot className="w-5 h-5 text-[#FCD34D]" aria-hidden="true" />
        <span className="text-[11px] font-bold leading-none mt-0.5">Git</span>
      </button>
    </>
  );
}
