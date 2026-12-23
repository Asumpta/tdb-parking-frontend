export const invalidMobileNumberMessage = "Enter a valid 10-digit mobile number starting with 5 to 9.";

export function normalizeMobileNumber(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  return digits.startsWith("91") && digits.length === 12 ? digits.slice(2) : digits;
}

export function isValidMobileNumber(phone: string): boolean {
  return /^[5-9]\d{9}$/.test(normalizeMobileNumber(phone));
}
