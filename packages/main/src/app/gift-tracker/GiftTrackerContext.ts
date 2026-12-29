import { createContext, useContext } from 'react';
import type { AskOptions } from './components/AskDialog';
import type { DataActions } from './components/SettingsPanel';
import type { GiftActions, GiftData, StoredGiftData } from './features/gifts';

export interface GiftTrackerState {
  data: GiftData;
  /** The saved form of `data`, for merges that work on it, as Drive's do. */
  stored: StoredGiftData;
  /** Replaces the saved data whole, as a merge's result does. */
  replaceStored: (next: StoredGiftData) => void;
  /** Oldest first. */
  years: number[];
  selectedYear: number;
  currentYear: number;
  setSelectedYear: (year: number) => void;
  /** Whether people marked as done are shown. */
  showArchived: boolean;
  setShowArchived: (showArchived: boolean) => void;
  actions: GiftActions;
  /**
   * Runs an action, then shows a message that can undo it. Undo restores the
   * data; `onUndo` takes back what the action did besides.
   */
  runUndoable: (
    message: string,
    action: () => void,
    onUndo?: () => void,
  ) => void;
  /** Copies of the data, and deleting it, for the settings. */
  dataActions: DataActions;
  /**
   * Opens a dialog: resolves with the text typed, '' for a yes, or null when
   * cancelled. Use it in place of the browser's confirm, prompt and alert.
   */
  ask: (options: AskOptions) => Promise<string | null>;
  /** A yes or no question; true for yes. */
  confirm: (
    message: string,
    options?: Omit<AskOptions, 'message' | 'input'>,
  ) => Promise<boolean>;
  /** Shows a short message. */
  notify: (message: string) => void;
  /** Whether Google Drive can be offered on this site. */
  isDriveAvailable: boolean;
  /** Opens the Drive dialog, to connect or see the state. */
  openDrive: () => void;
  /** Someone who started before, here or through Drive: no landing page. */
  hasStarted: boolean;
  /** Remembers that this browser has started, so the landing is skipped. */
  markStarted: () => void;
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
