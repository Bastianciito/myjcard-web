import type { components } from "@/lib/api/schema";

type NoteUpdate = components["schemas"]["NoteUpdate"];

export type Values = ReadonlyMap<string, string>;

export type Draft = { fields: Values; tags: string };

export type Saved = { fields: Values; tags: string[]; version: number };

export type Change = { field?: string; value: string; isKept: boolean };

export type Removed = { field: string; text: string };

export function tagsOf(text: string): string[] {
  return text.split(/\s+/).filter(Boolean);
}

export function sameTags(text: string, tags: string[]): boolean {
  return tagsOf(text).join(" ") === tags.join(" ");
}

export function savedOf(note: components["schemas"]["NoteDetail"]): Saved {
  return {
    fields: new Map(Object.entries(note.fields)),
    tags: note.tags,
    version: note.version,
  };
}

export function draftOf({ fields, tags }: Saved): Draft {
  return { fields, tags: tags.join(" ") };
}

function changedFields(
  names: string[],
  base: Saved,
  draft: Draft,
): [string, string][] {
  return names.flatMap((name): [string, string][] => {
    const value = draft.fields.get(name) ?? "";
    return value === (base.fields.get(name) ?? "") ? [] : [[name, value]];
  });
}

export function isEdited(names: string[], base: Saved, draft: Draft): boolean {
  return (
    changedFields(names, base, draft).length > 0 ||
    !sameTags(draft.tags, base.tags)
  );
}

export function updateOf(
  names: string[],
  base: Saved,
  draft: Draft,
): NoteUpdate | undefined {
  if (!isEdited(names, base, draft)) {
    return undefined;
  }
  const fields = changedFields(names, base, draft);
  return {
    ...(fields.length > 0 && { fields: Object.fromEntries(fields) }),
    ...(!sameTags(draft.tags, base.tags) && { tags: tagsOf(draft.tags) }),
  };
}

export function merge(
  names: string[],
  base: Saved,
  fresh: Saved,
  draft: Draft,
): { draft: Draft; changes: Change[]; removed: Removed[] } {
  const changes: Change[] = [];
  const fields = new Map<string, string>();
  for (const name of names) {
    const before = base.fields.get(name);
    const mine = draft.fields.get(name) ?? before ?? "";
    const theirs = fresh.fields.get(name) ?? "";
    const isMine = before !== undefined && mine !== before;
    if (theirs !== before) {
      changes.push({
        field: name,
        value: theirs,
        isKept: isMine && mine !== theirs,
      });
    }
    fields.set(name, isMine ? mine : theirs);
  }
  const removed = [...base.fields].flatMap(([field, before]) => {
    const mine = draft.fields.get(field) ?? before;
    return names.includes(field) || mine === before
      ? []
      : [{ field, text: mine }];
  });
  const theirTags = fresh.tags.join(" ");
  const isMine = !sameTags(draft.tags, base.tags);
  if (theirTags !== base.tags.join(" ")) {
    changes.push({
      value: theirTags,
      isKept: isMine && !sameTags(draft.tags, fresh.tags),
    });
  }
  return {
    draft: { fields, tags: isMine ? draft.tags : theirTags },
    changes,
    removed,
  };
}
