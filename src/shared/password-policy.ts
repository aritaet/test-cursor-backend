/** Why: small denylist blocks only trivially common secrets without complex rules. */
const COMMON_PASSWORDS = new Set(
  [
    "password",
    "password1",
    "password12",
    "password123",
    "12345678",
    "123456789",
    "1234567890",
    "qwerty12",
    "qwerty123",
    "11111111",
    "00000000",
    "abcdefgh",
    "letmein1",
    "iloveyou",
    "admin123",
    "welcome1",
    "passw0rd",
  ].map((p) => p.toLowerCase()),
);

export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_MAX_LENGTH = 128;

export type PasswordPolicyError =
  | "TOO_SHORT"
  | "TOO_LONG"
  | "COMMON_PASSWORD";

/** Why: enforce the project password policy in one place for set/reset. */
export function validatePasswordPolicy(
  password: string = "",
): PasswordPolicyError | null {
  if (password.length < PASSWORD_MIN_LENGTH) return "TOO_SHORT";
  if (password.length > PASSWORD_MAX_LENGTH) return "TOO_LONG";
  if (COMMON_PASSWORDS.has(password.toLowerCase())) return "COMMON_PASSWORD";
  return null;
}
