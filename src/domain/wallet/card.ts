/** Why: gateway attempts may keep a masked PAN only, never a full card number. */
export function maskablePan(value: string = ""): string | null {
  if (value.length === 0 || value.length > 32 || !value.includes("*")) return null;
  if (/\d{13,}/.test(value)) return null;
  return value;
}

/** Why: the verify payload's card hash is stored only when it is a SHA-256 digest. */
export function cardHashOrNull(value: string = ""): string | null {
  if (!/^[A-Fa-f0-9]{64}$/.test(value)) return null;
  return value;
}
