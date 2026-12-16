import { useCallback, useEffect, useRef, useState } from 'react';

interface Toast {
  id: number;
  message: string;
  onUndo?: () => void;
}

const VISIBLE_MS = 5000;

/** One message at a time; a new one replaces the last and restarts the timer. */
export const useUndoToast = () => {
  const [toast, setToast] = useState<Toast | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const nextId = useRef(0);

  const hideToast = useCallback(() => {
    clearTimeout(timer.current);
    setToast(null);
  }, []);

  const showToast = useCallback((message: string, onUndo?: () => void) => {
    clearTimeout(timer.current);
    nextId.current += 1;
    setToast({ id: nextId.current, message, onUndo });
    timer.current = setTimeout(() => {
      setToast(null);
    }, VISIBLE_MS);
  }, []);

  useEffect(
    () => () => {
      clearTimeout(timer.current);
    },
    [],
  );

  return { toast, showToast, hideToast };
};
