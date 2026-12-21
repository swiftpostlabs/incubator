import { useMemo } from 'react';
import type {
  GiftData,
  Idea,
  IdeaDraft,
  Item,
  ReceivedGiftDraft,
} from '../types.ts';
import * as groups from '../services/groups.ts';
import * as items from '../services/items.ts';
import * as received from '../services/received.ts';
import * as recipients from '../services/recipients.ts';
import * as themes from '../services/themes.ts';
import * as years from '../services/years.ts';
import type { AiPlan } from '../services/aiExchange.ts';
import * as share from '../services/share.ts';

type SetGiftData = (update: (data: GiftData) => GiftData) => void;

/** Card, idea, group and year actions over data the caller stores. */
export const useGifts = (setData: SetGiftData) =>
  useMemo(
    () => ({
      addRecipient: (name: string, year: number) => {
        setData((data) => recipients.addRecipient(data, name, year));
      },
      renameRecipient: (id: string, name: string) => {
        setData((data) => recipients.renameRecipient(data, id, name));
      },
      duplicateRecipient: (id: string, name: string) => {
        setData((data) => recipients.duplicateRecipient(data, id, name));
      },
      removeRecipient: (id: string) => {
        setData((data) => recipients.removeRecipient(data, id));
      },
      setArchived: (id: string, isArchived: boolean) => {
        setData((data) =>
          recipients.updateRecipient(data, id, (r) => ({ ...r, isArchived })),
        );
      },
      setResearched: (id: string, isResearched: boolean) => {
        setData((data) =>
          recipients.updateRecipient(data, id, (r) => ({ ...r, isResearched })),
        );
      },
      setRecipientNotes: (id: string, notes: string) => {
        setData((data) =>
          recipients.updateRecipient(data, id, (r) => ({ ...r, notes })),
        );
      },
      setTargetBudget: (id: string, targetBudget: number) => {
        setData((data) =>
          recipients.updateRecipient(data, id, (r) => ({ ...r, targetBudget })),
        );
      },
      addIdea: (recipientId: string, draft: IdeaDraft, ideaId?: string) => {
        setData((data) => recipients.addIdea(data, recipientId, draft, ideaId));
      },
      /** Several at once, so one Undo takes them all back. */
      /** An AI's answer in one step: the person's notes, its updates, then its new options. */
      applyAiPlan: (recipientId: string, plan: AiPlan) => {
        setData((data) => {
          const { about } = plan;
          // Applying the same plan twice adds its themes once.
          const withThemes = {
            ...data,
            themes: [
              ...data.themes,
              ...plan.themes.filter(
                ({ id }) => !data.themes.some((theme) => theme.id === id),
              ),
            ],
          };
          const withAbout =
            about === null ? withThemes : (
              recipients.updateRecipient(withThemes, recipientId, (r) => ({
                ...r,
                notes: about,
              }))
            );
          const updated = plan.updated.reduce(
            (next, { ideaId, changes }) =>
              recipients.updateIdea(next, recipientId, ideaId, changes),
            withAbout,
          );
          return plan.added.reduce(
            (next, draft) => recipients.addIdea(next, recipientId, draft),
            updated,
          );
        });
      },
      updateIdea: (
        recipientId: string,
        ideaId: string,
        changes: Partial<Idea>,
      ) => {
        setData((data) =>
          recipients.updateIdea(data, recipientId, ideaId, changes),
        );
      },
      toggleIdea: (recipientId: string, ideaId: string) => {
        setData((data) => recipients.toggleIdea(data, recipientId, ideaId));
      },
      removeIdea: (recipientId: string, ideaId: string) => {
        setData((data) => recipients.removeIdea(data, recipientId, ideaId));
      },
      /** Puts an option under the theme of this name, made if new; '' takes it out. */
      setIdeaTheme: (recipientId: string, ideaId: string, name: string) => {
        setData((data) => {
          if (name.trim() === '') {
            return recipients.updateIdea(data, recipientId, ideaId, {
              themeId: '',
            });
          }
          const added = themes.addTheme(data, name);
          return recipients.updateIdea(added.data, recipientId, ideaId, {
            themeId: added.themeId,
          });
        });
      },
      renameTheme: (themeId: string, name: string) => {
        setData((data) => themes.updateTheme(data, themeId, { name }));
      },
      optionToTheme: (recipientId: string, ideaId: string) => {
        setData((data) => themes.optionToTheme(data, recipientId, ideaId));
      },
      mergeThemes: (fromId: string, intoId: string, name: string) => {
        setData((data) => themes.mergeThemes(data, fromId, intoId, name));
      },
      linkItem: (itemId: string, recipientIds: string[]) => {
        setData((data) => items.linkItem(data, itemId, recipientIds));
      },
      mergeItem: (mergedId: string, keptId: string) => {
        setData((data) => items.mergeItem(data, mergedId, keptId));
      },
      replaceWithItem: (
        recipientId: string,
        ideaId: string,
        itemId: string,
      ) => {
        setData((data) =>
          items.replaceWithItem(data, recipientId, ideaId, itemId),
        );
      },
      updateItem: (itemId: string, changes: Partial<Omit<Item, 'id'>>) => {
        setData((data) => items.updateItem(data, itemId, changes));
      },
      setItemTheme: (itemId: string, name: string) => {
        setData((data) => items.setItemTheme(data, itemId, name));
      },
      addSharedCard: (shared: share.SharedCard) => {
        setData((data) => share.addSharedCard(data, shared));
      },
      markDistinct: (aId: string, bId: string) => {
        setData((data) => items.markDistinct(data, aId, bId));
      },
      copyIdea: (idea: Idea, recipientIds: string[]) => {
        setData((data) => recipients.copyIdea(data, idea, recipientIds));
      },
      createGroup: (recipientIds: string[], name: string) => {
        setData((data) => groups.createGroup(data, recipientIds, name));
      },
      dismissGroup: (id: string) => {
        setData((data) => groups.dismissGroup(data, id));
      },
      addYear: (year: number) => {
        setData((data) => years.addYear(data, year));
      },
      removeYear: (year: number) => {
        setData((data) => years.removeYear(data, year));
      },
      importYear: (from: number, to: number) => {
        setData((data) => years.importYear(data, from, to).data);
      },
      setBudgetOffset: (year: number, offset: number) => {
        setData((data) => years.setBudgetOffset(data, year, offset));
      },
      addMembers: (names: string[]) => {
        setData((data) => received.addMembers(data, names));
      },
      removeMember: (name: string) => {
        setData((data) => received.removeMember(data, name));
      },
      addReceived: (draft: ReceivedGiftDraft, year: number) => {
        setData((data) => received.addReceived(data, draft, year));
      },
      updateReceived: (id: string, changes: Partial<ReceivedGiftDraft>) => {
        setData((data) => received.updateReceived(data, id, changes));
      },
      removeReceived: (id: string) => {
        setData((data) => received.removeReceived(data, id));
      },
    }),
    [setData],
  );

export type GiftActions = ReturnType<typeof useGifts>;
