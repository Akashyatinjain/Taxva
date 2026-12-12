'use client';

import React, { useState, useRef, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import {
  Bot,
  Send,
  Sparkles,
  X,
  Maximize2,
  Trash2,
  Loader2,
  ChevronRight,
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { BRAND_NAME } from '@/lib/brand';
import { MOTION_EASE } from '@/lib/motion';

export interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
}

interface ChatbotProps {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
}

export default function Chatbot({ isOpen, onOpenChange }: ChatbotProps) {
  const router = useRouter();

  const initialGreeting: ChatMessage = {
    role: 'assistant',
    content: `Hello! I am the **${BRAND_NAME} AI assistant**. Ask me about Form 16, Old vs New tax regimes, Section 80C/80D deductions, or ITR timelines.`,
  };

  const [messages, setMessages] = useState<ChatMessage[]>([initialGreeting]);
  const [inputValue, setInputValue] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const conversation = useRef<HTMLDivElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (isOpen) closeButton.current?.focus({ preventScroll: true });
  }, [isOpen]);

  useEffect(() => {
    if (isOpen && conversation.current) {
      conversation.current.scrollTop = conversation.current.scrollHeight;
    }
  }, [messages, isLoading, isOpen]);

  const quickPrompts = [
    { label: 'Old vs New Regime', text: 'Which regime is better for my salary: Old or New?' },
    { label: '80C & 80D Limits', text: 'What deductions can I claim under Section 80C and 80D?' },
    { label: 'HRA Exemption', text: 'How is HRA exemption calculated?' },
    { label: 'ITR Deadlines', text: 'What is the ITR filing deadline and late fee penalty?' },
  ];

  const handleSendMessage = async (textToSend?: string) => {
    const text = (textToSend || inputValue).trim();
    if (!text || isLoading) return;

    const userMsg: ChatMessage = { role: 'user', content: text };
    const newHistory = [...messages, userMsg];
    setMessages(newHistory);
    setInputValue('');
    setIsLoading(true);

    try {
      const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';
      const token = typeof window !== 'undefined' ? localStorage.getItem('access_token') : null;

      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };
      if (token) {
        headers['Authorization'] = `Bearer ${token}`;
      }

      const res = await fetch(`${API_URL}/api/chat`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          messages: newHistory.map((m) => ({ role: m.role, content: m.content })),
        }),
      });

      if (!res.ok) {
        throw new Error(`Chat API error (${res.status})`);
      }

      const data = await res.json();
      const replyText = data.reply || "I'm sorry, I couldn't generate a response. Please try again.";
      setMessages([...newHistory, { role: 'assistant', content: replyText }]);
    } catch (err) {
      console.error('Chat error:', err);
      setMessages([
        ...newHistory,
        {
          role: 'assistant',
          content: 'The assistant is temporarily unavailable. Please try again in a moment.',
        },
      ]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleClearChat = () => {
    setMessages([initialGreeting]);
  };

  const handleExpandStudio = () => {
    onOpenChange(false);
    router.push('/chat');
  };

  const renderFormattedText = (content: string) => {
    const lines = content.split('\n');
    return (
      <div className="space-y-1.5 text-[13.5px] leading-relaxed">
        {lines.map((line, idx) => {
          if (!line.trim()) {
            return <div key={idx} className="h-1" />;
          }
          if (line.startsWith('### ')) {
            return (
              <h4 key={idx} className="mt-2 mb-1 font-heading text-sm font-bold text-[#092645]">
                {line.replace('### ', '')}
              </h4>
            );
          }
          if (line.startsWith('**') && line.endsWith('**')) {
            return (
              <p key={idx} className="font-bold text-[#092645]">
                {line.replace(/\*\*/g, '')}
              </p>
            );
          }
          if (line.startsWith('- ') || line.startsWith('* ')) {
            const raw = line.substring(2);
            return (
              <div key={idx} className="flex items-start gap-2 pl-1">
                <span className="mt-0.5 shrink-0 font-bold text-[#F58220]">•</span>
                <span
                  dangerouslySetInnerHTML={{
                    __html: raw.replace(/\*\*(.*?)\*\*/g, '<strong class="font-semibold text-[#092645]">$1</strong>'),
                  }}
                />
              </div>
            );
          }
          return (
            <p
              key={idx}
              dangerouslySetInnerHTML={{
                __html: line.replace(/\*\*(.*?)\*\*/g, '<strong class="font-semibold text-[#092645]">$1</strong>'),
              }}
            />
          );
        })}
      </div>
    );
  };

  return (
    <>
      {!isOpen && (
        <button
          type="button"
          onClick={() => onOpenChange(true)}
          className="fixed right-4 bottom-4 z-50 flex min-h-[46px] cursor-pointer items-center gap-2.5 rounded-xl border border-[#153B60] bg-[#092645] px-4 py-2.5 text-white shadow-lg transition-colors hover:bg-[#153B60] sm:right-6 sm:bottom-6"
          aria-label={`Open ${BRAND_NAME} AI Assistant`}
        >
          <span className="grid size-7 place-items-center rounded-lg bg-[#F58220] text-[#092645]">
            <Sparkles className="h-4 w-4" aria-hidden="true" />
          </span>
          <span className="hidden text-sm font-semibold sm:inline">AI Tax Assistant</span>
        </button>
      )}

      <AnimatePresence>
        {isOpen && (
          <motion.div
            role="region"
            aria-labelledby="public-chat-title"
            onKeyDown={(event) => {
              if (event.key === 'Escape') onOpenChange(false);
            }}
            initial={{ opacity: 0, y: 16, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.98 }}
            transition={{ duration: 0.2, ease: MOTION_EASE }}
            className="fixed inset-x-3 bottom-3 z-50 flex h-[560px] max-h-[85dvh] flex-col overflow-hidden rounded-xl border border-[#E2E8F0] bg-white shadow-2xl sm:right-6 sm:bottom-6 sm:left-auto sm:w-[410px]"
          >
            {/* Header */}
            <div className="shrink-0 bg-[#092645] p-4 text-white">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <div className="grid size-9 place-items-center rounded-lg bg-[#153B60] text-[#F58220]">
                    <Bot className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <div>
                    <h2 id="public-chat-title" className="font-heading text-sm font-bold text-white">
                      {BRAND_NAME} AI Assistant
                    </h2>
                    <p className="text-xs text-slate-300">General Indian tax guidance</p>
                  </div>
                </div>

                <div className="flex items-center gap-1 text-slate-200">
                  <button
                    type="button"
                    onClick={handleExpandStudio}
                    aria-label="Open full AI studio"
                    className="grid size-8 cursor-pointer place-items-center rounded-lg transition-colors hover:bg-white/10 hover:text-white"
                  >
                    <Maximize2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={handleClearChat}
                    aria-label="Clear conversation"
                    className="grid size-8 cursor-pointer place-items-center rounded-lg transition-colors hover:bg-white/10 hover:text-white"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                  <button
                    ref={closeButton}
                    type="button"
                    onClick={() => onOpenChange(false)}
                    aria-label="Close assistant"
                    className="ml-1 grid size-8 cursor-pointer place-items-center rounded-lg transition-colors hover:bg-white/10 hover:text-white"
                  >
                    <X className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              </div>
            </div>

            {/* Messages */}
            <div
              ref={conversation}
              role="log"
              aria-label="Conversation"
              className="flex-1 space-y-4 overflow-y-auto bg-[#F5F7FA] p-4"
            >
              {messages.map((msg, i) => (
                <div key={i} className={`flex gap-2.5 ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                  {msg.role === 'assistant' && (
                    <div className="mt-0.5 grid size-7 shrink-0 place-items-center rounded-lg border border-[#E2E8F0] bg-white text-[#092645]">
                      <Bot className="h-4 w-4" aria-hidden="true" />
                    </div>
                  )}

                  <div
                    className={`max-w-[85%] rounded-xl px-3.5 py-3 shadow-2xs ${
                      msg.role === 'user'
                        ? 'bg-[#092645] text-white'
                        : 'border border-[#E2E8F0] bg-white text-[#092645]'
                    }`}
                  >
                    {msg.role === 'user' ? (
                      <p className="text-[13.5px] leading-relaxed whitespace-pre-wrap">{msg.content}</p>
                    ) : (
                      renderFormattedText(msg.content)
                    )}
                  </div>
                </div>
              ))}

              {isLoading && (
                <div className="flex items-start gap-2.5">
                  <div className="grid size-7 shrink-0 place-items-center rounded-lg border border-[#E2E8F0] bg-white text-[#092645]">
                    <Bot className="h-4 w-4" aria-hidden="true" />
                  </div>
                  <div className="flex items-center gap-2 rounded-xl border border-[#E2E8F0] bg-white px-3.5 py-3 text-[#475569] shadow-2xs">
                    <Loader2 className="h-4 w-4 animate-spin text-[#F58220]" aria-hidden="true" />
                    <span className="text-xs font-medium">Reviewing tax rules...</span>
                  </div>
                </div>
              )}
            </div>

            {/* Quick Prompt Chips */}
            {messages.length <= 2 && (
              <div className="flex flex-wrap gap-1.5 border-t border-[#E2E8F0] bg-white px-3.5 py-2.5">
                {quickPrompts.map((q) => (
                  <button
                    key={q.label}
                    type="button"
                    onClick={() => handleSendMessage(q.text)}
                    disabled={isLoading}
                    className="cursor-pointer rounded-md border border-[#E2E8F0] bg-[#F5F7FA] px-2.5 py-1.5 text-xs font-semibold text-[#092645] transition-colors hover:border-[#F58220] hover:bg-[#FFF2E6] disabled:opacity-50"
                  >
                    {q.label}
                  </button>
                ))}
              </div>
            )}

            {/* Input */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleSendMessage();
              }}
              className="shrink-0 border-t border-[#E2E8F0] bg-white p-3"
            >
              <div className="flex items-center gap-2 rounded-lg border border-[#E2E8F0] bg-[#F5F7FA] px-3 py-1 focus-within:border-[#092645] focus-within:bg-white focus-within:ring-2 focus-within:ring-[#092645]/15">
                <input
                  type="text"
                  aria-label="Your tax question"
                  value={inputValue}
                  onChange={(e) => setInputValue(e.target.value)}
                  placeholder="Ask a tax question..."
                  disabled={isLoading}
                  className="min-w-0 flex-1 bg-transparent py-1.5 text-sm text-[#092645] outline-none placeholder:text-[#64748B]"
                />
                <button
                  type="submit"
                  aria-label="Send question"
                  disabled={!inputValue.trim() || isLoading}
                  className="grid size-8 shrink-0 cursor-pointer place-items-center rounded-md bg-[#F58220] text-[#092645] transition-colors hover:bg-[#DE7012] disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <Send className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>

              <div className="mt-2 flex flex-wrap items-center justify-between gap-2 px-1 text-[11px] text-[#64748B]">
                <span>Keep PAN, OTPs, and documents out of chat.</span>
                <button
                  type="button"
                  onClick={handleExpandStudio}
                  className="inline-flex cursor-pointer items-center gap-0.5 font-semibold text-[#092645] hover:underline"
                >
                  <span>Full AI Studio</span>
                  <ChevronRight className="h-3 w-3" aria-hidden="true" />
                </button>
              </div>
            </form>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
