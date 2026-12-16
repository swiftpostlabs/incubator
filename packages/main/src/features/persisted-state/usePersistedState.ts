import { useCallback, useEffect, useRef, useState } from 'react';

interface Options<TValue> {
  key: string;
  fallback: TValue;
  /** Turns stored JSON into a value, or null when it cannot be read. */
  parse: (stored: unknown) => TValue | null;
  /** Another tab changed the value, so this tab's older copies are outdated. */
  onOtherTabChange?: () => void;
}

const parseStored = <TValue>(
  stored: string,
  parse: Options<TValue>['parse'],
): TValue | null => {
  try {
    return parse(JSON.parse(stored));
  } catch {
    return null;
  }
};

/**
 * State kept in localStorage. `isLoaded` is false during static rendering and
 * the first client render, so both produce the same markup.
 *
 * A stored value that cannot be parsed is copied to `<key>.unreadable` before
 * anything overwrites it. Pass a stable `parse` function.
 */
export const usePersistedState = <TValue>({
  key,
  fallback,
  parse,
  onOtherTabChange,
}: Options<TValue>) => {
  const [value, setInternalValue] = useState(fallback);
  const [isLoaded, setIsLoaded] = useState(false);
  const [wasStored, setWasStored] = useState(false);
  const [hasSaveError, setHasSaveError] = useState(false);
  const latest = useRef(fallback);
  const notify = useRef(onOtherTabChange);
  useEffect(() => {
    notify.current = onOtherTabChange;
  }, [onOtherTabChange]);

  useEffect(() => {
    const read = (stored: string | null): boolean => {
      if (stored === null) {
        return false;
      }
      const parsed = parseStored(stored, parse);
      if (parsed === null) {
        localStorage.setItem(`${key}.unreadable`, stored);
        return false;
      }
      latest.current = parsed;
      setInternalValue(parsed);
      return true;
    };

    try {
      setWasStored(read(localStorage.getItem(key)));
    } catch (error) {
      console.error(`Could not read "${key}":`, error);
    }
    setIsLoaded(true);

    // Another tab saved: follow it, so this tab cannot overwrite its work.
    const handleStorage = (event: StorageEvent) => {
      if (event.key === key) {
        if (read(event.newValue)) {
          notify.current?.();
        }
      }
    };
    window.addEventListener('storage', handleStorage);
    return () => {
      window.removeEventListener('storage', handleStorage);
    };
  }, [key, parse]);

  /** Returns whether the value was stored, and not only kept on the page. */
  const setValue = useCallback(
    (update: (current: TValue) => TValue): boolean => {
      const next = update(latest.current);
      latest.current = next;
      setInternalValue(next);
      try {
        localStorage.setItem(key, JSON.stringify(next));
        setHasSaveError(false);
        return true;
      } catch (error) {
        console.error(`Could not save "${key}":`, error);
        setHasSaveError(true);
        return false;
      }
    },
    [key],
  );

  /** Deletes the copy kept of a value that could not be read. */
  const discardUnreadable = useCallback(() => {
    try {
      localStorage.removeItem(`${key}.unreadable`);
    } catch {
      // Storage is blocked, so nothing was stored either.
    }
  }, [key]);

  return {
    value,
    setValue,
    isLoaded,
    /** Whether a value was found here when the page loaded. */
    wasStored,
    hasSaveError,
    discardUnreadable,
  };
};
