let pageUser: string | undefined;

export function setPageUser(id: string | undefined): void {
  pageUser = id;
}

export function isPageUser(session: unknown): boolean {
  const id = (session as { user?: { id?: unknown } | null } | null | undefined)
    ?.user?.id;
  return pageUser !== undefined && id === pageUser;
}
