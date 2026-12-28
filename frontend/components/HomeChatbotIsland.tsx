'use client';

import dynamic from 'next/dynamic';
import { useState } from 'react';

const Chatbot = dynamic(() => import('@/components/Chatbot'), { ssr: false });

export function HomeChatbotIsland() {
  const [open, setOpen] = useState(false);
  return <Chatbot isOpen={open} onOpenChange={setOpen} />;
}
