export const HOME_PATH = "/";
export const LOGIN_PATH = "/login";
export const LOGIN_SENT_EARLY_PATH = "/login?sent=early";
export const DECKS_PATH = "/decks";
export const PRESETS_PATH = "/settings/presets";

export function deckPagePath(id: string): string {
  return `${DECKS_PATH}/${id}`;
}
