import { randomInt } from "crypto";

const CROCKFORD = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";

/** Why: merchant correlation keys stay opaque without ambiguous letters. */
export function createCorrelationKey(length: number = 64): string {
  let key = "";
  for (let index = 0; index < length; index += 1) {
    key += CROCKFORD[randomInt(CROCKFORD.length)];
  }
  return key;
}
