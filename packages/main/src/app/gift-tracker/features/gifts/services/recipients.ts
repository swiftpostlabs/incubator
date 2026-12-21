import type { GiftData, Idea, IdeaDraft, Recipient } from '../types.ts';
import {
  createId,
  isGroup,
  mapAssignees,
  membersFromName,
  applyIdeaChanges,
} from '../utils/gifts.ts';

/** Every function here returns new data and leaves its input untouched, so undo can keep the old value. */

export const createRecipient = (
  name: string,
  year: number,
  overrides: Partial<Recipient> = {},
): Recipient => ({
  id: createId(),
  name: name.trim(),
  members: membersFromName(name),
  year,
  ideas: [],
  isArchived: false,
  targetBudget: 0,
  isResearched: false,
  notes: '',
  ...overrides,
});

export const hasRecipient = (
  data: GiftData,
  name: string,
  year: number,
): boolean =>
  data.recipients.some(
    (recipient) =>
      recipient.year === year &&
      recipient.name.toLowerCase() === name.trim().toLowerCase(),
  );

export const addRecipient = (
  data: GiftData,
  name: string,
  year: number,
): GiftData => ({
  ...data,
  recipients: [...data.recipients, createRecipient(name, year)],
});

/**
 * A person's name is who they are, so their members follow it; a group's
 * members stay, and only its card is renamed.
 */
export const renameRecipient = (
  data: GiftData,
  id: string,
  name: string,
): GiftData =>
  updateRecipient(data, id, (recipient) => ({
    ...recipient,
    name: name.trim(),
    members: isGroup(recipient) ? recipient.members : membersFromName(name),
  }));

export const updateRecipient = (
  data: GiftData,
  id: string,
  update: (recipient: Recipient) => Recipient,
): GiftData => ({
  ...data,
  recipients: data.recipients.map((recipient) =>
    recipient.id === id ? update(recipient) : recipient,
  ),
});

/**
 * A copy of a card under another name, right after it: the same ideas to
 * consider, with nothing chosen, bought, given or rated yet.
 */
export const duplicateRecipient = (
  data: GiftData,
  id: string,
  name: string,
): GiftData => {
  const index = data.recipients.findIndex((recipient) => recipient.id === id);
  const source = data.recipients[index];
  if (source === undefined) {
    return data;
  }
  const notYet = {
    appreciation: 0,
    rejectionReason: '',
    boughtDate: '',
    deliveryDate: '',
    assignees: null,
  } as const;
  const copy = createRecipient(name, source.year, {
    targetBudget: source.targetBudget,
    ideas: source.ideas.map((idea) => ({
      ...idea,
      ...notYet,
      // The same items; what was noted or marked for the first person stays
      // theirs.
      personNotes: '',
      labels: [],
      id: createId(),
      links: idea.links.map((link) => ({ ...link, id: createId() })),
      variants: idea.variants.map((variant) => ({
        ...variant,
        ...notYet,
        links: variant.links.map((link) => ({ ...link, id: createId() })),
      })),
      selected: false,
    })),
  });
  const recipients = [...data.recipients];
  recipients.splice(index + 1, 0, copy);
  return { ...data, recipients };
};

export const removeRecipient = (data: GiftData, id: string): GiftData => ({
  ...data,
  recipients: data.recipients.filter((recipient) => recipient.id !== id),
});

/** The first idea on a card starts selected. */
const appendIdea = (
  recipient: Recipient,
  draft: IdeaDraft,
  id = createId(),
): Recipient => ({
  ...recipient,
  isArchived: false,
  ideas: [
    ...recipient.ideas,
    { ...draft, id, selected: recipient.ideas.length === 0 },
  ],
});

export const addIdea = (
  data: GiftData,
  recipientId: string,
  draft: IdeaDraft,
  /** Given when the caller needs to find the new idea, such as to edit it. */
  ideaId?: string,
): GiftData =>
  updateRecipient(data, recipientId, (recipient) =>
    appendIdea(recipient, draft, ideaId),
  );

export const updateIdea = (
  data: GiftData,
  recipientId: string,
  ideaId: string,
  changes: Partial<Idea>,
): GiftData =>
  updateRecipient(data, recipientId, (recipient) => ({
    ...recipient,
    ideas: recipient.ideas.map((idea) =>
      idea.id === ideaId ? applyIdeaChanges(idea, changes) : idea,
    ),
  }));

/** Chooses one of an idea's variants, or none with ''. */
export const chooseVariant = (
  data: GiftData,
  recipientId: string,
  ideaId: string,
  variantId: string,
): GiftData =>
  updateIdea(data, recipientId, ideaId, { chosenVariant: variantId });

export const toggleIdea = (
  data: GiftData,
  recipientId: string,
  ideaId: string,
): GiftData =>
  updateRecipient(data, recipientId, (recipient) => ({
    ...recipient,
    ideas: recipient.ideas.map((idea) =>
      idea.id === ideaId ? { ...idea, selected: !idea.selected } : idea,
    ),
  }));

export const removeIdea = (
  data: GiftData,
  recipientId: string,
  ideaId: string,
): GiftData =>
  updateRecipient(data, recipientId, (recipient) => ({
    ...recipient,
    ideas: recipient.ideas.filter((idea) => idea.id !== ideaId),
  }));

export const copyIdea = (
  data: GiftData,
  idea: Idea,
  recipientIds: string[],
): GiftData => ({
  ...data,
  recipients: data.recipients.map((recipient) =>
    recipientIds.includes(recipient.id) ?
      appendIdea(recipient, {
        ...mapAssignees(idea, () => null),
        // The same item; what was noted or marked for the first person stays
        // theirs.
        personNotes: '',
        labels: [],
      })
    : recipient,
  ),
});
