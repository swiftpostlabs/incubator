import { useCallback, useEffect, useRef, useState } from 'react';

interface Options<TValue> {
  key: string;
  fallback: TValue;
  /** Turns stored JSON into a value, or null when it cannot be read. */
  parse: (stored: unknown) => TValue | null;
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
}: Options<TValue>) => {
  const [value, setInternalValue] = useState(fallback);
  const [isLoaded, setIsLoaded] = useState(false);
  const [hasSaveError, setHasSaveError] = useState(false);
  const latest = useRef(fallback);

  useEffect(() => {
    const read = (stored: string | null) => {
      if (stored === null) {
        return;
      }
      const parsed = parseStored(stored, parse);
      if (parsed === null) {
        localStorage.setItem(`${key}.unreadable`, stored);
        return;
      }
      latest.current = parsed;
      setInternalValue(parsed);
    };

    try {
      read(localStorage.getItem(key));
    } catch (error) {
      console.error(`Could not read "${key}":`, error);
    }
    setIsLoaded(true);

    // Another tab saved: follow it, so this tab cannot overwrite its work.
    const handleStorage = (event: StorageEvent) => {
      if (event.key === key) {
        read(event.newValue);
      }
    };
    window.addEventListener('storage', handleStorage);
    return () => {
      window.removeEventListener('storage', handleStorage);
    };
  }, [key, parse]);

  const setValue = useCallback(
    (update: (current: TValue) => TValue) => {
      const next = update(latest.current);
      latest.current = next;
      setInternalValue(next);
      try {
        localStorage.setItem(key, JSON.stringify(next));
        setHasSaveError(false);
      } catch (error) {
        console.error(`Could not save "${key}":`, error);
        setHasSaveError(true);
      }
    },
    [key],
  );

  return { value, setValue, isLoaded, hasSaveError };
};
