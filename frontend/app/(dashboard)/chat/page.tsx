'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bot,
  Check,
  CheckCircle2,
  Copy,
  Loader2,
  Plus,
  RefreshCw,
  Send,
  ShieldAlert,
  Sparkles,
  Trash2,
  User,
} from 'lucide-react';
import { SafeMarkdown } from '@/components/SafeMarkdown';
import { BRAND_NAME } from '@/lib/brand';
import { formatAssessmentYearLabel, useSelectedAssessmentYear } from '@/lib/assessmentYear';
import { getApiBaseUrl, getAuthToken } from '@/lib/auth-client';
import { Alert, Badge, Button, Card, PageHeader, Select } from '@/components/ui';
import { formatINR, useStorageItem } from '@/lib/format';
import { notifyWorkflowUpdated } from '@/lib/workflow';

export interface ChatMessage {
  role: 'user' | 'assistant';
  text: string;
  isError?: boolean;
  toolUsed?: string | null;
  proposedChanges?: Record<string, unknown> | null;
}

type ChatSessionSummary = {
  id: number;
  title: string;
  assessment_year: string;
  message_count: number;
};

const quickPrompts = [
  { title: 'Compare Regimes', query: 'Based on my draft salary and deductions, should I choose Old or New Tax Regime?' },
  { title: 'What-if +₹20k 80C', query: 'How much tax can I save if I invest another ₹20,000 in Section 80C?' },
  { title: '80C & 80D Limits', query: 'What deductions can I claim under Old Regime (80C, 80D, 80CCD)?' },
  { title: 'HRA & Capital Gains', query: 'How is HRA exemption calculated and what are STCG/LTCG equity rates?' },
];

export default function ChatPage() {
  const [selectedAy] = useSelectedAssessmentYear();
  const initialGreeting: ChatMessage = useMemo(
    () => ({
      role: 'assistant',
      text:
        `Hello! I am the **${BRAND_NAME} AI Tax Studio** for **${formatAssessmentYearLabel(selectedAy)}**.\n\n` +
        'I link securely to a PII-redacted summary of your return draft (excluding PAN/bank numbers) and use TAXVA’s deterministic calculation engine for regime and tax-saving questions.',
    }),
    [selectedAy],
  );

  const [sessions, setSessions] = useState<ChatSessionSummary[]>([]);
  const [activeSessionId, setActiveSessionId] = useState<number | null>(null);
  const [input, setInput] = useState('');
  const [messages, setMessages] = useState<ChatMessage[]>([initialGreeting]);
  const [loading, setLoading] = useState(false);
  const [applyingProposed, setApplyingProposed] = useState(false);
  const [applySuccessMsg, setApplySuccessMsg] = useState<string>('');
  const [copiedIdx, setCopiedIdx] = useState<number | null>(null);
  const storedTaxData = useStorageItem('parsedTaxData');
  const hasDraftContext = Boolean(storedTaxData);
  const [lastFailedPrompt, setLastFailedPrompt] = useState<string | null>(null);
  const [sessionsTick, setSessionsTick] = useState(0);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const token = getAuthToken();
    if (!token) return;
    const controller = new AbortController();
    fetch(`${getApiBaseUrl()}/api/chat/sessions`, {
      headers: { Authorization: `Bearer ${token}` },
      cache: 'no-store',
      signal: controller.signal,
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!controller.signal.aborted && Array.isArray(data?.sessions)) {
          setSessions(data.sessions);
        }
      })
      .catch(() => {});
    return () => controller.abort();
  }, [sessionsTick]);

  const handleSelectSession = async (sessionIdStr: string) => {
    if (!sessionIdStr) {
      setActiveSessionId(null);
      setMessages([initialGreeting]);
      return;
    }
    const sid = Number(sessionIdStr);
    const token = getAuthToken();
    if (!token || !sid) return;
    try {
      const res = await fetch(`${getApiBaseUrl()}/api/chat/sessions/${sid}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) return;
      const data = await res.json();
      setActiveSessionId(sid);
      const loaded: ChatMessage[] = Array.isArray(data.messages)
        ? data.messages.map((m: { role: 'user' | 'assistant'; content: string; tool_used?: string | null }) => ({
            role: m.role,
            text: m.content,
            toolUsed: m.tool_used ?? null,
          }))
        : [];
      setMessages(loaded.length > 0 ? loaded : [initialGreeting]);
    } catch {}
  };

  const handleNewConversation = () => {
    setActiveSessionId(null);
    setMessages([initialGreeting]);
    setLastFailedPrompt(null);
    setApplySuccessMsg('');
  };

  const handleDeleteSession = async () => {
    if (!activeSessionId) {
      handleNewConversation();
      return;
    }
    const token = getAuthToken();
    if (token) {
      await fetch(`${getApiBaseUrl()}/api/chat/sessions/${activeSessionId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      }).catch(() => {});
    }
    setSessionsTick((n) => n + 1);
    handleNewConversation();
  };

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
    setApplySuccessMsg('');
    setLoading(true);

    try {
      const parsedData = localStorage.getItem('parsedTaxData');
      const token = getAuthToken();

      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (token) headers['Authorization'] = `Bearer ${token}`;

      let userContext: Record<string, unknown> | null = null;
      if (parsedData) {
        try {
          const raw = JSON.parse(parsedData);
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

      const res = await fetch(`${getApiBaseUrl()}/api/chat`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          session_id: activeSessionId,
          assessment_year: selectedAy,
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
      if (data.session_id && !activeSessionId) {
        setActiveSessionId(Number(data.session_id));
      }
      setMessages([
        ...currentMessages,
        {
          role: 'assistant',
          text: data.reply,
          toolUsed: data.tool_results?.tool_used ?? null,
          proposedChanges: data.proposed_changes ?? null,
        },
      ]);
      setSessionsTick((n) => n + 1);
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

  const handleApplyProposedChange = async (proposed: Record<string, unknown>) => {
    const token = getAuthToken();
    if (!token) return;
    setApplyingProposed(true);
    setApplySuccessMsg('');
    try {
      const payload: Record<string, unknown> = { assessment_year: selectedAy };
      for (const [k, v] of Object.entries(proposed)) {
        if (k !== 'requires_user_confirmation' && typeof v === 'number') {
          payload[k] = v;
        }
      }
      const res = await fetch(`${getApiBaseUrl()}/api/profile`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        setApplySuccessMsg('Confirmed tax deduction update saved to your active return draft.');
        notifyWorkflowUpdated();
      }
    } finally {
      setApplyingProposed(false);
    }
  };

  const copyToClipboard = (text: string, idx: number) => {
    navigator.clipboard.writeText(text);
    setCopiedIdx(idx);
    setTimeout(() => setCopiedIdx(null), 2000);
  };

  return (
    <div className="flex min-h-[540px] flex-col gap-4 pb-2 lg:h-[calc(100dvh-7rem)]">
      <PageHeader
        breadcrumbs={[{ label: 'Dashboard', href: '/dashboard' }, { label: 'AI Tax Studio' }]}
        title={`${BRAND_NAME} AI Tax Studio`}
        subtitle={`Context-aware guidance powered by TAXVA's deterministic tax engine (${formatAssessmentYearLabel(selectedAy)}).`}
        actions={
          <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
            {hasDraftContext && <Badge variant="orange">Draft Context Linked (PAN Redacted)</Badge>}
            {sessions.length > 0 && (
              <Select
                aria-label="Conversation history"
                value={activeSessionId ? String(activeSessionId) : ''}
                onChange={(e) => void handleSelectSession(e.target.value)}
                className="w-full sm:w-auto sm:max-w-[200px]"
              >
                <option value="">Current / New Chat</option>
                {sessions.map((s) => (
                  <option key={s.id} value={String(s.id)}>
                    {s.title} ({s.message_count})
                  </option>
                ))}
              </Select>
            )}
            <Button variant="secondary" size="sm" onClick={handleNewConversation}>
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>New</span>
            </Button>
            <Button variant="secondary" size="sm" onClick={() => void handleDeleteSession()}>
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{activeSessionId ? 'Delete' : 'Clear'}</span>
            </Button>
          </div>
        }
      />

      {applySuccessMsg && <Alert variant="success">{applySuccessMsg}</Alert>}

      <Card className="flex min-h-0 flex-1 flex-col overflow-hidden">
        {/* Disclaimer Strip */}
        <div className="flex items-center gap-2 border-b border-[#E2E8F0] bg-[#FFF2E6]/60 px-4 py-2 text-xs text-[#092645]">
          <ShieldAlert className="h-4 w-4 shrink-0 text-[#9A4A07]" aria-hidden="true" />
          <span>
            Informational guidance only — not guaranteed professional tax or CA representation. Do not enter PANs, bank details, or OTPs.
          </span>
        </div>

        {/* Messages Log */}
        <div role="log" aria-label="AI Tax Studio conversation" className="min-h-[300px] flex-1 space-y-4 overflow-y-auto bg-[#F5F7FA] p-3.5 sm:p-6">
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
                    <>
                      {msg.toolUsed && (
                        <div className="mb-2">
                          <Badge variant="navy">Verified Calculation Tool: {msg.toolUsed}</Badge>
                        </div>
                      )}
                      <SafeMarkdown content={msg.text} />
                    </>
                  )}
                </div>

                {msg.proposedChanges && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#F58220]/40 bg-[#FFF2E6] px-3 py-2 text-xs">
                    <span className="font-semibold text-[#092645]">
                      Proposed update:{' '}
                      {Object.entries(msg.proposedChanges)
                        .filter(([k]) => k !== 'requires_user_confirmation')
                        .map(([k, v]) => `${k} = ${typeof v === 'number' ? formatINR(v) : String(v)}`)
                        .join(', ')}
                    </span>
                    <Button
                      variant="primary"
                      size="sm"
                      loading={applyingProposed}
                      onClick={() => void handleApplyProposedChange(msg.proposedChanges!)}
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Confirm &amp; Apply to Draft</span>
                    </Button>
                  </div>
                )}

                {msg.role === 'assistant' && !msg.isError && (
                  <button
                    type="button"
                    onClick={() => copyToClipboard(msg.text, idx)}
                    className="inline-flex min-h-[36px] cursor-pointer items-center gap-1 rounded-md px-2.5 py-1.5 text-[11px] font-semibold text-[#64748B] hover:bg-white hover:text-[#092645]"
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
                  <Button variant="secondary" size="sm" onClick={() => void handleSend(lastFailedPrompt)}>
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
                onClick={() => void handleSend(q.query)}
                disabled={loading}
                className="inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-[#F5F7FA] px-3 py-1.5 text-xs font-semibold text-[#092645] transition-colors hover:border-[#F58220] hover:bg-[#FFF2E6] disabled:opacity-50"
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
            void handleSend();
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
