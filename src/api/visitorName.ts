export const invalidVisitorNameMessage = "Use letters, spaces, and apostrophes only for your name.";

export function isValidVisitorName(name: string): boolean {
  const trimmedName = name.trim();
  return /\p{L}/u.test(trimmedName)
    && /^[\p{L}\p{M}]+(?: +[\p{L}\p{M}]+|['’][\p{L}\p{M}]+)*$/u.test(trimmedName);
}
