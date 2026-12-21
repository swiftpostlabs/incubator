import type { GiftData, Idea, Theme } from '../types.ts';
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
