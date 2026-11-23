import React, { createContext, useContext, useState, useCallback, useEffect, useRef } from 'react';
import { CheckCircle2, AlertCircle, Info, X } from 'lucide-react';

interface Toast {
  id: string;
  type: 'success' | 'error' | 'info';
  message: string;
  opacity: number;
}

const MAX_VISIBLE_TOASTS = 5;
const TOAST_DURATION_MS = 3000;

interface ToastContextType {
  toast: (message: string, type?: 'success' | 'error' | 'info') => void;
}

const ToastContext = createContext<ToastContextType>({
  toast: () => {},
});

export const useToast = () => useContext(ToastContext);

export const ToastProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const toastsRef = useRef<Toast[]>([]);
  const timers = useRef(new Map<string, ReturnType<typeof setTimeout>>());

  const updateToasts = useCallback((updater: (current: Toast[]) => Toast[]) => {
    const next = updater(toastsRef.current);
    toastsRef.current = next;
    setToasts(next);
  }, []);

  useEffect(() => () => {
    timers.current.forEach((timer) => clearTimeout(timer));
    timers.current.clear();
    toastsRef.current = [];
  }, []);

  const toast = useCallback((message: string, type: 'success' | 'error' | 'info' = 'info') => {
    const id = `toast-${Date.now()}-${Math.random()}`;
    const existing = toastsRef.current;
    const next = [...existing.map((item) => ({ ...item, opacity: Math.max(0, Math.round((item.opacity - 0.2) * 100) / 100) })), { id, type, message, opacity: 1 }];
    const evicted = next.slice(0, Math.max(0, next.length - MAX_VISIBLE_TOASTS));
    evicted.forEach((item) => {
      const timer = timers.current.get(item.id);
      if (timer) clearTimeout(timer);
      timers.current.delete(item.id);
    });
    updateToasts(() => next.slice(-MAX_VISIBLE_TOASTS));

    const timer = setTimeout(() => {
      timers.current.delete(id);
      updateToasts((current) => current.filter((item) => item.id !== id));
    }, TOAST_DURATION_MS);
    timers.current.set(id, timer);
  }, [updateToasts]);

  const removeToast = useCallback((id: string) => {
    const timer = timers.current.get(id);
    if (timer) clearTimeout(timer);
    timers.current.delete(id);
    updateToasts((current) => current.filter((item) => item.id !== id));
  }, [updateToasts]);

  return (
    <ToastContext.Provider value={{ toast }}>
      {children}
      <div aria-live="polite" className="fixed bottom-6 right-6 z-[9999] flex flex-col gap-2 pointer-events-none max-w-md">
        {toasts.map((t) => (
          <div
            role="status"
            key={t.id}
            style={{ opacity: t.opacity }}
            className="pointer-events-auto flex items-center gap-3 px-4 py-3 rounded-xl bg-slate-900/90 backdrop-blur-xl border border-white/10 shadow-2xl text-sm text-slate-100 animate-slide-up transition-opacity duration-200"
          >
            {t.type === 'success' && <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />}
            {t.type === 'error' && <AlertCircle className="w-5 h-5 text-rose-400 shrink-0" />}
            {t.type === 'info' && <Info className="w-5 h-5 text-slate-200 shrink-0" />}
            <span className="flex-1 break-words">{t.message}</span>
            <button
              aria-label="关闭提示"
              onClick={() => removeToast(t.id)}
              className="text-slate-400 hover:text-white transition-colors p-1"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
};
