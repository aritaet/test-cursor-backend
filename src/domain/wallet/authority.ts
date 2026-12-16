/** Why: a sandbox authority must not be verified against the live gateway, or the reverse. */
export function authorityAccepted(authority: string = "", sandbox: boolean = true): boolean {
  if (authority.length === 0) return false;
  if (sandbox) return authority.startsWith("S");
  return !authority.startsWith("S");
}
