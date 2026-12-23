/**
 * Plain-language messages for Supabase Auth errors, so players never see
 * "Token has expired or is invalid" or a raw rate-limit string. DOM-free.
 */

/** How long our codes are, set in Supabase by `pnpm sign-in-limits`. */
export const CODE_LENGTH = 8;
/** What the field accepts: any length Supabase can be set to, so changing it never locks players out. */
export const CODE_MIN = 6;
export const CODE_MAX = 10;

const TOO_MANY_TRIES = "Too many tries from your connection. Wait five minutes, then try again.";

interface AuthErrorLike {
  code?: string;
  status?: number;
  message: string;
}

/**
 * Why a sign-in code wasn't sent. "wait": this address got one moments ago,
 * so the newest code works and another can go out in `seconds`. "paused": no
 * email is going out for now, but a code sent earlier still works.
 */
export class SendCodeError extends Error {
  constructor(
    message: string,
    readonly reason: "wait" | "paused" | "other",
    readonly seconds = 0,
  ) {
    super(message);
  }
}

/** `google`: the player can sign in with Google from where they are. */
export function sendCodeError(error: AuthErrorLike, google: boolean): SendCodeError {
  const orGoogle = google ? ", or continue with Google" : "";
  // Supabase gives the per-address cooldown and the site-wide hourly limit the same code.
  const cooldown = /only request this after (\d+) second/i.exec(error.message);
  if (cooldown) {
    const seconds = Number(cooldown[1]);
    return new SendCodeError(`Wait ${seconds} seconds before asking for another code.`, "wait", seconds);
  }
  if (error.code === "over_email_send_rate_limit") {
    return new SendCodeError(
      `Lots of players are signing in, so we can't email more codes right now. Try again in an hour${orGoogle}. A code from the last 15 minutes still works.`,
      "paused",
    );
  }
  if (error.code === "captcha_failed") {
    return new SendCodeError(
      `We couldn't check that you're not a bot. Turn off any content blocker for this page and try again${orGoogle}.`,
      "other",
    );
  }
  // The email provider refused it, for example at its daily limit.
  if (/error sending .*email/i.test(error.message)) {
    return new SendCodeError(
      `We can't send email right now. Try again in an hour${orGoogle}. A code from the last 15 minutes still works.`,
      "paused",
    );
  }
  return new SendCodeError(authErrorMessage(error), "other");
}

export function authErrorMessage(error: AuthErrorLike): string {
  switch (error.code) {
    case "otp_expired":
    case "invalid_credentials":
      return "That code didn't work. Check the newest email, or send a new code.";
    case "over_request_rate_limit":
      return TOO_MANY_TRIES;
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
  if (error.status === 429) return TOO_MANY_TRIES;
  if (error.status === 0 || /fetch|network/i.test(error.message)) {
    return "We couldn't reach the sign-in service. Check your connection and try again.";
  }
  return "Something went wrong signing in. Try again.";
}

/** Digits only, at most CODE_MAX: forgives spaces and dashes from a pasted code. */
export function cleanCode(input: string): string {
  return input.replace(/\D/g, "").slice(0, CODE_MAX);
}
