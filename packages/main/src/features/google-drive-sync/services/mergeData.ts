import type { MergeAnswers, MergeConflict } from '../types.ts';

type Entry = Record<string, unknown>;

const isEntry = (value: unknown): value is Entry =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const isSame = (a: unknown, b: unknown): boolean =>
  JSON.stringify(a) === JSON.stringify(b);

/** Entries by id, or null when the list is not one of entries with their own ids. */
const toEntriesById = (list: unknown[]): Map<string, Entry> | null => {
  const entries = new Map<string, Entry>();
  for (const item of list) {
    if (!isEntry(item) || typeof item.id !== 'string' || entries.has(item.id)) {
      return null;
    }
    entries.set(item.id, item);
  }
  return entries;
};

const pick = (entry: Entry | undefined, keys: string[]): Entry | undefined =>
  entry && Object.fromEntries(keys.map((key) => [key, entry[key]]));

interface Options {
  /** The copy both sides last agreed on; null when there is none. */
  base: unknown;
  local: unknown;
  remote: unknown;
  /** Fields that only make sense together, so they are kept or replaced as one. */
  linked?: string[][];
  answers?: MergeAnswers;
}

/**
 * Combines two copies that both changed. Whatever changed on one side only is taken
 * over; lists of entries with an `id` merge entry by entry, and lists of plain
 * values by what was added and removed. What both sides changed differently is a
 * conflict, settled by `answers` or else reported. Without a base nothing counts
 * as deleted.
 */
export const mergeData = ({
  base,
  local,
  remote,
  linked = [],
  answers = {},
}: Options): { data: unknown; conflicts: MergeConflict[] } => {
  const conflicts: MergeConflict[] = [];

  const ask = (
    localValue: unknown,
    remoteValue: unknown,
    path: string[],
    entries: Entry[],
  ): unknown => {
    // The values are part of the key: an answer never applies to newer ones.
    const key = JSON.stringify([path, localValue, remoteValue]);
    if (!Object.hasOwn(answers, key)) {
      conflicts.push({
        key,
        path,
        entries,
        local: localValue,
        remote: remoteValue,
      });
      return localValue;
    }
    return answers[key] === 'local' ? localValue : remoteValue;
  };

  /** `undefined` stands for "not there". */
  const merge = (
    b: unknown,
    l: unknown,
    r: unknown,
    path: string[],
    entries: Entry[],
  ): unknown => {
    if (isSame(l, r) || isSame(r, b)) {
      return l;
    }
    if (isSame(l, b)) {
      return r;
    }
    if (Array.isArray(l) && Array.isArray(r)) {
      return mergeLists(Array.isArray(b) ? b : [], l, r, path, entries);
    }
    if (isEntry(l) && isEntry(r)) {
      return mergeEntries(isEntry(b) ? b : undefined, l, r, path, entries);
    }
    return ask(l, r, path, entries);
  };

  const mergeEntries = (
    b: Entry | undefined,
    l: Entry,
    r: Entry,
    path: string[],
    entries: Entry[],
  ): Entry => {
    const merged: Entry = {};
    const groups = linked.filter((keys) =>
      keys.every((key) => key in l && key in r),
    );
    for (const keys of groups) {
      const [before, here, there] = [b, l, r].map((entry) => pick(entry, keys));
      const value =
        isSame(here, there) || isSame(there, before) ? here
        : isSame(here, before) ? there
        : ask(here, there, [...path, keys[0]], entries);
      Object.assign(merged, value);
    }
    const grouped = new Set(groups.flat());
    for (const key of new Set([...Object.keys(r), ...Object.keys(l)])) {
      if (grouped.has(key)) {
        continue;
      }
      const value = merge(b?.[key], l[key], r[key], [...path, key], entries);
      if (value !== undefined) {
        merged[key] = value;
      }
    }
    return merged;
  };

  const mergeLists = (
    b: unknown[],
    l: unknown[],
    r: unknown[],
    path: string[],
    entries: Entry[],
  ): unknown => {
    const [before, here, there] = [b, l, r].map(toEntriesById);
    if (before && here && there) {
      return [...new Set([...there.keys(), ...here.keys()])]
        .map((id) => {
          const [mine, theirs] = [here.get(id), there.get(id)];
          return merge(
            before.get(id),
            mine,
            theirs,
            [...path, id],
            [
              ...entries,
              ...[mine ?? theirs].filter((entry) => entry !== undefined),
            ],
          );
        })
        .filter((entry) => entry !== undefined);
    }
    if ([...b, ...l, ...r].some((item) => typeof item === 'object')) {
      return ask(l, r, path, entries);
    }
    const merged = [
      ...r.filter((item) => l.includes(item) || !b.includes(item)),
      ...l.filter((item) => !r.includes(item) && !b.includes(item)),
    ];
    // Each side took out what the other kept: nobody asked for an empty list.
    return merged.length === 0 && l.length > 0 && r.length > 0 ?
        ask(l, r, path, entries)
      : merged;
  };

  return { data: merge(base ?? undefined, local, remote, [], []), conflicts };
};
