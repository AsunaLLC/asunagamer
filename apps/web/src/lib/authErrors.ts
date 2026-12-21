/**
 * Plain-language messages for Supabase Auth errors, so players never see
 * "Token has expired or is invalid" or a raw rate-limit string. DOM-free.
 */

/** Supabase's email code is 6 digits by default and can be set up to 10. */
export const CODE_MIN = 6;
export const CODE_MAX = 10;

export function authErrorMessage(error: { code?: string; status?: number; message: string }): string {
  switch (error.code) {
    case "otp_expired":
    case "invalid_credentials":
      return "That code didn't work. Check the newest email, or send a new code.";
    case "over_email_send_rate_limit":
    case "over_request_rate_limit":
      return "Too many tries for now. Wait a minute, then try again.";
    case "email_address_invalid":
    case "validation_failed":
      return "That email address doesn't look right. Check it and try again.";
    case "email_address_not_authorized":
      return "We can't send email to that address yet. Try Google, or another address.";
    case "signup_disabled":
      return "New accounts are paused right now. Try again later.";
    case "provider_disabled":
    case "email_provider_disabled":
      return "That sign-in method is switched off right now.";
  }
  if (/token has expired or is invalid/i.test(error.message)) {
    return "That code didn't work. Check the newest email, or send a new code.";
  }
  if (/only request this after/i.test(error.message)) return "Wait a minute before asking for another code.";
  if (error.status === 429) return "Too many tries for now. Wait a minute, then try again.";
  if (error.status === 0 || /fetch|network/i.test(error.message)) {
    return "We couldn't reach the sign-in service. Check your connection and try again.";
  }
  return "Something went wrong signing in. Try again.";
}

/** Digits only, at most CODE_MAX: forgives spaces and dashes from a pasted code. */
export function cleanCode(input: string): string {
  return input.replace(/\D/g, "").slice(0, CODE_MAX);
}
