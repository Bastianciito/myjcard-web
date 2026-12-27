export const HOME_PATH = "/";
export const LOGIN_PATH = "/login";
export const LOGIN_SENT_EARLY_PATH = "/login?sent=early";
export const DECKS_PATH = "/decks";
export const PRESETS_PATH = "/settings/presets";
export const NOTES_PATH = "/notes";
export const NEW_NOTE_PATH = "/notes/new";

export function deckPagePath(id: string): string {
  return `${DECKS_PATH}/${id}`;
}

export function notePagePath(id: string): string {
  return `${NOTES_PATH}/${id}`;
}

export function searchPath(q: string, cursor?: string): string {
  const query = new URLSearchParams({
    ...(q === "" ? {} : { q }),
    ...(cursor === undefined ? {} : { cursor }),
  }).toString();
  return query === "" ? NOTES_PATH : `${NOTES_PATH}?${query}`;
}
