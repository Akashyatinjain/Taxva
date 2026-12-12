'use client';

import { useState } from 'react';
import Chatbot from '@/components/Chatbot';

export function HomeChatbotIsland() {
  const [open, setOpen] = useState(false);
  return <Chatbot isOpen={open} onOpenChange={setOpen} />;
}
