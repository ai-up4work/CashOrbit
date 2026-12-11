'use client';

import AiOrb from './AiOrb';
import { useUI } from '@/contexts/ui';

/** Floating mini brain: opens the assistant. Hidden while the assistant is open. */
export default function AiFab() {
  const { assistant, openAssistant } = useUI();
  if (assistant) return null;
  return (
    <button className="aifab" onClick={openAssistant} aria-label="Ask CashOrbit">
      <span className="fring" />
      <span className="fglow" />
      <span className="fcore"><AiOrb state="idle" /></span>
    </button>
  );
}
