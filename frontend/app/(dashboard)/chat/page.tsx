'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  Bot,
  Check,
  Copy,
  Loader2,
  RefreshCw,
  Send,
  ShieldAlert,
  Sparkles,
  Trash2,
  User,
} from 'lucide-react';
import { BRAND_NAME } from '@/lib/brand';
import { CURRENT_ASSESSMENT_YEAR } from '@/lib/assessmentYear';
import { Badge, Button, Card, PageHeader } from '@/components/ui';
import { useStorageItem } from '@/lib/format';

export interface ChatMessage {
  role: 'user' | 'assistant';
  text: string;
  isError?: boolean;
}

const quickPrompts = [
  { title: 'Compare Regimes', query: 'Based on my salary, should I choose Old or New Tax Regime?' },
  { title: '80C & 80D Limits', query: 'What are all the deductions I can claim to reduce tax under Old Regime?' },
  { title: 'HRA Formula', query: 'How can I calculate my maximum HRA exemption?' },
  { title: 'Capital Gains Rates', query: 'What are the latest STCG and LTCG tax rates on shares and mutual funds?' },
];

export default function ChatPage() {
  const initialGreeting: ChatMessage = {
    role: 'assistant',
    text:
      `Hello! I am the **${BRAND_NAME} AI Tax Assistant** for **AY ${CURRENT_ASSESSMENT_YEAR}**.\n\n` +
      'Ask about Form 16 items, Old vs New tax slabs, Section 80C/80D/HRA deductions, or capital gains rules. Keep PAN numbers, OTPs, and passwords out of chat.',
  };

  const [input, setInput] = useState('');
  const [messages, setMessages] = useState<ChatMessage[]>([initialGreeting]);
  const [loading, setLoading] = useState(false);
  const [copiedIdx, setCopiedIdx] = useState<number | null>(null);
  const storedTaxData = useStorageItem('parsedTaxData');
  const hasDraftContext = Boolean(storedTaxData);
  const [lastFailedPrompt, setLastFailedPrompt] = useState<string | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, loading]);

  const handleSend = async (textToSend?: string) => {
    const text = (textToSend || input).trim();
    if (!text || loading) return;

    const userMessage: ChatMessage = { role: 'user', text };
    const currentMessages = [...messages, userMessage];
    setMessages(currentMessages);
    setInput('');
    setLastFailedPrompt(null);
    setLoading(true);

    try {
      const parsedData = localStorage.getItem('parsedTaxData');
      const token = localStorage.getItem('access_token');

      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (token) headers['Authorization'] = `Bearer ${token}`;

      let userContext: Record<string, unknown> | null = null;
      if (parsedData) {
        try {
          const raw = JSON.parse(parsedData);
          // Avoid sending PAN into chat payload unnecessarily
          userContext = {
            gross_salary: raw.gross_salary,
            deductions_80c: raw.deductions_80c,
            tds_deducted: raw.tds_deducted,
            other_income: raw.other_income,
            home_loan_interest: raw.home_loan_interest,
            capital_gains: raw.capital_gains,
          };
        } catch {
          userContext = null;
        }
      }

      const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';
      const res = await fetch(`${API_URL}/api/chat`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          messages: currentMessages
            .filter((m) => !m.isError)
            .map((m) => ({ role: m.role, content: m.text })),
          user_context: userContext,
        }),
      });

      if (!res.ok) {
        throw new Error(`Chat API returned ${res.status}`);
      }

      const data = await res.json();
      setMessages([...currentMessages, { role: 'assistant', text: data.reply }]);
    } catch (error) {
      console.error('Chat error:', error);
      setLastFailedPrompt(text);
      setMessages([
        ...currentMessages,
        {
          role: 'assistant',
          isError: true,
          text: 'Unable to reach the AI assistant right now. Check your connection and retry your question.',
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  const copyToClipboard = (text: string, idx: number) => {
    navigator.clipboard.writeText(text);
    setCopiedIdx(idx);
    setTimeout(() => setCopiedIdx(null), 2000);
  };

  const renderFormatted = (content: string) => {
    const lines = content.split('\n');
    return (
      <div className="space-y-2 text-sm leading-relaxed">
        {lines.map((line, idx) => {
          if (!line.trim()) return <div key={idx} className="h-1" />;
          if (line.startsWith('### ')) {
            return (
              <h3 key={idx} className="mt-2 mb-1 font-heading text-base font-bold text-[#092645]">
                {line.replace('### ', '')}
              </h3>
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
    <div className="flex h-[calc(100dvh-7rem)] min-h-[540px] flex-col gap-4 pb-2">
      <PageHeader
        breadcrumbs={[{ label: 'Dashboard', href: '/dashboard' }, { label: 'AI Tax Studio' }]}
        title={`${BRAND_NAME} AI Tax Studio`}
        subtitle={`Conversational guidance for Indian Income Tax rules (AY ${CURRENT_ASSESSMENT_YEAR}).`}
        actions={
          <div className="flex items-center gap-2">
            {hasDraftContext && <Badge variant="orange">Draft Salary Context Linked</Badge>}
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                setMessages([initialGreeting]);
                setLastFailedPrompt(null);
              }}
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Clear Chat</span>
            </Button>
          </div>
        }
      />

      <Card className="flex min-h-0 flex-1 flex-col overflow-hidden">
        {/* Disclaimer Strip */}
        <div className="flex items-center gap-2 border-b border-[#E2E8F0] bg-[#FFF2E6]/60 px-4 py-2 text-xs text-[#092645]">
          <ShieldAlert className="h-4 w-4 shrink-0 text-[#9A4A07]" aria-hidden="true" />
          <span>
            AI guidance is informational only and not formal Chartered Accountant representation. Do not enter PANs or OTPs.
          </span>
        </div>

        {/* Messages Log */}
        <div role="log" aria-label="AI Tax Studio conversation" className="flex-1 space-y-4 overflow-y-auto bg-[#F5F7FA] p-4 sm:p-6">
          {messages.map((msg, idx) => (
            <div
              key={idx}
              className={`flex max-w-[90%] gap-3 sm:max-w-[80%] ${msg.role === 'user' ? 'ml-auto flex-row-reverse' : ''}`}
            >
              <div
                className={`mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg ${
                  msg.role === 'user'
                    ? 'bg-[#092645] text-white'
                    : 'border border-[#E2E8F0] bg-white text-[#092645]'
                }`}
              >
                {msg.role === 'user' ? <User className="h-4 w-4" aria-hidden="true" /> : <Bot className="h-4 w-4" aria-hidden="true" />}
              </div>

              <div className="min-w-0 space-y-1.5">
                <div
                  className={`rounded-xl px-4 py-3 shadow-2xs ${
                    msg.role === 'user'
                      ? 'bg-[#092645] text-white'
                      : msg.isError
                      ? 'border border-[#FECACA] bg-[#FEF2F2] text-[#991B1B]'
                      : 'border border-[#E2E8F0] bg-white text-[#092645]'
                  }`}
                >
                  {msg.role === 'user' ? (
                    <p className="text-sm leading-relaxed whitespace-pre-wrap">{msg.text}</p>
                  ) : (
                    renderFormatted(msg.text)
                  )}
                </div>

                {msg.role === 'assistant' && !msg.isError && (
                  <button
                    type="button"
                    onClick={() => copyToClipboard(msg.text, idx)}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold text-[#64748B] hover:bg-white hover:text-[#092645]"
                  >
                    {copiedIdx === idx ? (
                      <>
                        <Check className="h-3 w-3 text-[#15803D]" aria-hidden="true" />
                        <span className="text-[#15803D]">Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3 w-3" aria-hidden="true" />
                        <span>Copy response</span>
                      </>
                    )}
                  </button>
                )}

                {msg.isError && lastFailedPrompt && idx === messages.length - 1 && (
                  <Button variant="secondary" size="sm" onClick={() => handleSend(lastFailedPrompt)}>
                    <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Retry Question</span>
                  </Button>
                )}
              </div>
            </div>
          ))}

          {loading && (
            <div className="flex items-start gap-3" role="status">
              <div className="grid size-8 shrink-0 place-items-center rounded-lg border border-[#E2E8F0] bg-white text-[#092645]">
                <Bot className="h-4 w-4" aria-hidden="true" />
              </div>
              <div className="flex items-center gap-2.5 rounded-xl border border-[#E2E8F0] bg-white px-4 py-3 text-sm text-[#475569]">
                <Loader2 className="h-4 w-4 animate-spin text-[#F58220]" aria-hidden="true" />
                <span>Analyzing tax provisions…</span>
              </div>
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>

        {/* Quick Suggested Questions */}
        {messages.length <= 3 && (
          <div className="flex flex-wrap gap-2 border-t border-[#E2E8F0] bg-white px-4 py-3">
            {quickPrompts.map((q) => (
              <button
                key={q.title}
                type="button"
                onClick={() => handleSend(q.query)}
                disabled={loading}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-[#F5F7FA] px-3 py-1.5 text-xs font-semibold text-[#092645] transition-colors hover:border-[#F58220] hover:bg-[#FFF2E6] disabled:opacity-50"
              >
                <Sparkles className="h-3.5 w-3.5 text-[#F58220]" aria-hidden="true" />
                <span>{q.title}</span>
              </button>
            ))}
          </div>
        )}

        {/* Input Form */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSend();
          }}
          className="shrink-0 border-t border-[#E2E8F0] bg-white p-3 sm:p-4"
        >
          <div className="flex items-center gap-2">
            <input
              type="text"
              aria-label="Ask a tax question"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask about 80C, 80D, HRA, capital gains, or Old vs New regime..."
              disabled={loading}
              className="input-field flex-1"
            />
            <Button
              type="submit"
              variant="primary"
              disabled={!input.trim() || loading}
              aria-label="Send question"
              className="shrink-0 px-4"
            >
              <Send className="h-4 w-4" aria-hidden="true" />
              <span className="hidden sm:inline">Send</span>
            </Button>
          </div>
        </form>
      </Card>
    </div>
  );
}
