'use client';

import React from 'react';

function renderInlineTokens(text: string): React.ReactNode[] {
  const parts: React.ReactNode[] = [];
  // Safe React tokenizer supporting **bold** and `code` without dangerouslySetInnerHTML
  const tokenRegex = /(\*\*[^*]+\*\*|`[^`]+`)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let keyIdx = 0;

  while ((match = tokenRegex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      parts.push(text.slice(lastIndex, match.index));
    }
    const token = match[0];
    if (token.startsWith('**') && token.endsWith('**')) {
      parts.push(
        <strong key={`b-${keyIdx++}`} className="font-semibold text-[#092645]">
          {token.slice(2, -2)}
        </strong>,
      );
    } else if (token.startsWith('`') && token.endsWith('`')) {
      parts.push(
        <code
          key={`c-${keyIdx++}`}
          className="rounded bg-[#F1F5F9] px-1.5 py-0.5 font-mono text-xs text-[#092645]"
        >
          {token.slice(1, -1)}
        </code>,
      );
    }
    lastIndex = match.index + token.length;
  }

  if (lastIndex < text.length) {
    parts.push(text.slice(lastIndex));
  }
  return parts;
}

export function SafeMarkdown({
  content,
  compact = false,
}: {
  content: string;
  compact?: boolean;
}) {
  const lines = content.split('\n');
  return (
    <div className={compact ? 'space-y-1.5 text-[13.5px] leading-relaxed' : 'space-y-2 text-sm leading-relaxed'}>
      {lines.map((line, idx) => {
        const trimmed = line.trim();
        if (!trimmed) return <div key={idx} className="h-1" />;
        if (trimmed === '---') {
          return <hr key={idx} className="my-2 border-[#E2E8F0]" />;
        }
        if (line.startsWith('### ')) {
          return (
            <h3
              key={idx}
              className={
                compact
                  ? 'mt-2 mb-1 font-heading text-sm font-bold text-[#092645]'
                  : 'mt-2 mb-1 font-heading text-base font-bold text-[#092645]'
              }
            >
              {renderInlineTokens(line.slice(4))}
            </h3>
          );
        }
        if (line.startsWith('- ') || line.startsWith('* ')) {
          return (
            <div key={idx} className="flex items-start gap-2 pl-1">
              <span className="mt-0.5 shrink-0 font-bold text-[#F58220]">•</span>
              <span>{renderInlineTokens(line.slice(2))}</span>
            </div>
          );
        }
        return <p key={idx}>{renderInlineTokens(line)}</p>;
      })}
    </div>
  );
}
