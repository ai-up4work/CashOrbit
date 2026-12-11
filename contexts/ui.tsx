'use client';

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';

interface UI {
  sheet: ReactNode;
  msg: string;
  toast: (message: string) => void;
  openSheet: (node: ReactNode) => void;
  closeSheet: () => void;
  assistant: boolean;
  openAssistant: () => void;
  closeAssistant: () => void;
}

const Ctx = createContext<UI>({ sheet: null, msg: '', toast: () => {}, openSheet: () => {}, closeSheet: () => {}, assistant: false, openAssistant: () => {}, closeAssistant: () => {} });
export const useUI = () => useContext(Ctx);

/** Toasts and the centred "sheet" used for forms such as profile, account and finish-flow. */
export function UIProvider({ children }: { children: ReactNode }) {
  const [msg, setMsg] = useState('');
  const [sheet, setSheet] = useState<ReactNode>(null);
  const [assistant, setAssistant] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const toast = useCallback((m: string) => {
    setMsg(m);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setMsg(''), 3200);
  }, []);
  const openSheet = useCallback((n: ReactNode) => setSheet(n), []);
  const closeSheet = useCallback(() => setSheet(null), []);
  const openAssistant = useCallback(() => setAssistant(true), []);
  const closeAssistant = useCallback(() => setAssistant(false), []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && (setSheet(null), setAssistant(false));
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return <Ctx.Provider value={{ sheet, msg, toast, openSheet, closeSheet, assistant, openAssistant, closeAssistant }}>{children}</Ctx.Provider>;
}

/**
 * Renders the toast and the sheet. It must sit INSIDE DataProvider (see AppShell), because sheets
 * such as the profile form read app data.
 */
export function ModalHost() {
  const { sheet, msg, closeSheet } = useUI();
  return (
    <>
      <div id="modal" className={sheet ? 'on' : ''} onClick={(e) => e.target === e.currentTarget && closeSheet()}>
        <div className="sheet" id="sheet" role="dialog" aria-modal="true">
          {sheet}
        </div>
      </div>
      <div id="toast" role="status" className={msg ? 'on' : ''}>
        {msg}
      </div>
    </>
  );
}
