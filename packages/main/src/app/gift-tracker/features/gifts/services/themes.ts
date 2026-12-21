import { createIdeaDraft } from '../types.ts';
import type { GiftData, Idea, Theme, Variant } from '../types.ts';
import { createId } from '../utils/gifts.ts';

/** A theme's name for matching: case, spaces and punctuation aside. */
export const themeKey = (name: string) =>
  name
    .toLowerCase()
    .normalize('NFKD')
    // Accents aside: the marks NFKD splits off.
    .replace(/\p{M}/gu, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();

/** The theme with this name, however it is written, if there is one. */
export const findTheme = (themes: Theme[], name: string) => {
  const key = themeKey(name);
  return key === '' ? undefined : (
      themes.find((theme) => themeKey(theme.name) === key)
    );
};

/**
 * Adds a theme, or finds the one with this name already. Themes are shared by
 * every card, like the items in them.
 */
export const addTheme = (
  data: GiftData,
  name: string,
  id = createId(),
): { data: GiftData; themeId: string } => {
  const existing = findTheme(data.themes, name);
  if (existing) {
    return { data, themeId: existing.id };
  }
  const theme: Theme = { id, name: name.trim(), notes: '', links: [] };
  return { data: { ...data, themes: [...data.themes, theme] }, themeId: id };
};

export const updateTheme = (
  data: GiftData,
  id: string,
  changes: Partial<Omit<Theme, 'id'>>,
): GiftData => ({
  ...data,
  themes: data.themes.map((theme) =>
    theme.id === id ? { ...theme, ...changes } : theme,
  ),
});

export interface IdeaGroup {
  /** null for an option without a theme, which stands alone. */
  theme: Theme | null;
  ideas: Idea[];
}

/**
 * Options in their order, with each theme's options gathered where its first
 * one is: under any sort, a theme ranks by its best option, and an option
 * without a theme keeps its own place.
 */
export const groupByTheme = (ideas: Idea[], themes: Theme[]): IdeaGroup[] => {
  const byId = new Map(themes.map((theme) => [theme.id, theme]));
  const groups: IdeaGroup[] = [];
  const open = new Map<string, IdeaGroup>();
  for (const idea of ideas) {
    const theme = byId.get(idea.themeId);
    if (!theme) {
      groups.push({ theme: null, ideas: [idea] });
      continue;
    }
    const group = open.get(theme.id);
    if (group) {
      group.ideas.push(idea);
    } else {
      const created = { theme, ideas: [idea] };
      open.set(theme.id, created);
      groups.push(created);
    }
  }
  return groups;
};

/**
 * Makes an option with variants into a theme: the theme takes the option's
 * name, notes and links, and each variant becomes an option of its own in
 * it, with what this card had noted for that variant. The chosen variant
 * keeps the tick. The old item stays in the pool, and on other cards.
 */
export const optionToTheme = (
  data: GiftData,
  recipientId: string,
  ideaId: string,
  makeId = createId,
): GiftData => {
  const card = data.recipients.find(({ id }) => id === recipientId);
  const idea = card?.ideas.find(({ id }) => id === ideaId);
  if (!card || !idea || idea.variants.length === 0) {
    return data;
  }
  const isKnown = findTheme(data.themes, idea.title) !== undefined;
  const added = addTheme(data, idea.title, makeId());
  // A theme of that name already has its own notes and links.
  const themed =
    isKnown ?
      added.data
    : updateTheme(added.data, added.themeId, {
        notes: idea.notes,
        links: idea.links,
      });
  const keeper =
    idea.variants.find(({ id }) => id === idea.chosenVariant) ??
    idea.variants[0];
  const options: Idea[] = idea.variants.map((variant) => ({
    ...createIdeaDraft(),
    ...pickVariantFields(variant),
    id: makeId(),
    title: variant.title.trim() || idea.title,
    themeId: added.themeId,
    selected: idea.selected && idea.chosenVariant === variant.id,
    // What was noted about the person goes with the chosen one.
    personNotes: variant === keeper ? idea.personNotes : '',
  }));
  return {
    ...themed,
    recipients: themed.recipients.map((recipient) =>
      recipient.id === recipientId ?
        {
          ...recipient,
          ideas: recipient.ideas.flatMap((other) =>
            other.id === ideaId ? options : [other],
          ),
        }
      : recipient,
    ),
  };
};

const pickVariantFields = ({ id: _id, title: _title, ...fields }: Variant) =>
  fields;

/** Nothing happened to it for this person yet: it can go without a loss. */
/** Nothing happened to the option on its card: dropping it loses nothing. */
export const isUntouched = (idea: Idea) =>
  !idea.selected &&
  idea.boughtDate === '' &&
  idea.deliveryDate === '' &&
  idea.appreciation === 0 &&
  idea.personNotes === '';

/**
 * Moves every item of one theme into another, under the name chosen, and
 * drops the emptied theme. On each card, an untouched option of the merged
 * theme goes when another of the same name stays, so the same gift does not
 * show twice; a ticked or noted one always stays. Items stay in the pool.
 */
export const mergeThemes = (
  data: GiftData,
  fromId: string,
  intoId: string,
  name: string,
): GiftData => {
  if (fromId === intoId) {
    return updateTheme(data, intoId, { name });
  }
  const retheme = <TValue extends { themeId: string }>(value: TValue) =>
    value.themeId === fromId ? { ...value, themeId: intoId } : value;
  return {
    ...data,
    items: data.items.map(retheme),
    themes: data.themes
      .filter(({ id }) => id !== fromId)
      .map((theme) => (theme.id === intoId ? { ...theme, name } : theme)),
    recipients: data.recipients.map((card) => {
      const ideas = card.ideas.map(retheme);
      const named = (idea: Idea) =>
        ideas.filter(
          (other) =>
            other.themeId === intoId &&
            themeKey(other.title) === themeKey(idea.title),
        );
      const isDropped = (idea: Idea) => {
        if (idea.themeId !== intoId || !isUntouched(idea)) {
          return false;
        }
        const same = named(idea);
        // Keep one: a touched one if any, else the first.
        const keeper = same.find((other) => !isUntouched(other)) ?? same[0];
        return keeper !== idea;
      };
      return { ...card, ideas: ideas.filter((idea) => !isDropped(idea)) };
    }),
  };
};
