import { createContext, useContext } from 'react';
import type { GiftActions, GiftData } from './features/gifts';

export interface GiftTrackerState {
  data: GiftData;
  /** Oldest first. */
  years: number[];
  selectedYear: number;
  currentYear: number;
  setSelectedYear: (year: number) => void;
  /** Whether people marked as done are shown. */
  showArchived: boolean;
  setShowArchived: (showArchived: boolean) => void;
  actions: GiftActions;
  /** Runs an action, then shows a message that can undo it. */
  runUndoable: (message: string, action: () => void) => void;
}

export const GiftTrackerContext = createContext<GiftTrackerState | null>(null);

/** The state every page of the gift tracker shares. */
export const useGiftTracker = (): GiftTrackerState => {
  const state = useContext(GiftTrackerContext);
  if (state === null) {
    throw new Error('useGiftTracker must be used inside GiftTrackerShell');
  }
  return state;
};
