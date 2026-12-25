const USER_ID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const TOKEN_PUBLIC_ID = /^[0-9A-Za-z]{1,22}$/;
const USER_LABEL = "user:";
const TOKEN_LABEL = "|pat:";

function isPrincipal(userId: string, tokenPublicId?: string): boolean {
  return (
    USER_ID.test(userId) &&
    (tokenPublicId === undefined || TOKEN_PUBLIC_ID.test(tokenPublicId))
  );
}

export function isPrincipalText(value: unknown): boolean {
  if (typeof value !== "string" || !value.startsWith(USER_LABEL)) {
    return false;
  }
  const [userId = "", tokenPublicId, ...rest] = value
    .slice(USER_LABEL.length)
    .split(TOKEN_LABEL);
  return rest.length === 0 && isPrincipal(userId, tokenPublicId);
}

export class Principal {
  readonly #text: string;

  constructor(userId: string, tokenPublicId?: string) {
    if (!isPrincipal(userId, tokenPublicId)) {
      throw new Error("a principal needs a user id and a public token id");
    }
    const token =
      tokenPublicId === undefined ? "" : `${TOKEN_LABEL}${tokenPublicId}`;
    this.#text = `${USER_LABEL}${userId}${token}`;
  }

  toString(): string {
    return this.#text;
  }
}
