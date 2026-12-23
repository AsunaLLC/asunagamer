import { describe, expect, it } from "vitest";
import { authErrorMessage, cleanCode, sendCodeError } from "./authErrors";

describe("authErrorMessage", () => {
  it("explains a wrong or expired code", () => {
    expect(authErrorMessage({ code: "otp_expired", message: "Token has expired or is invalid" })).toMatch(/code didn't work/);
  });

  it("covers rate limits by status", () => {
    expect(authErrorMessage({ status: 429, message: "x" })).toMatch(/Too many tries/);
  });

  it("never echoes an unknown server message", () => {
    expect(authErrorMessage({ message: "pq: relation does not exist" })).toBe("Something went wrong signing in. Try again.");
  });
});

describe("sendCodeError", () => {
  const LIMIT = "over_email_send_rate_limit";

  it("tells one address's cooldown from the whole site's limit, which share a code", () => {
    const wait = sendCodeError(
      { code: LIMIT, status: 429, message: "For security purposes, you can only request this after 42 seconds." },
      true,
    );
    expect(wait).toMatchObject({ reason: "wait", seconds: 42 });
    const paused = sendCodeError({ code: LIMIT, status: 429, message: "email rate limit exceeded" }, false);
    expect(paused.reason).toBe("paused");
    expect(paused.message).toMatch(/Try again in an hour\. A code from the last 15 minutes still works/);
  });

  it("treats a refusal by the email provider as a pause", () => {
    for (const message of ["Error sending magic link email", "Error sending confirmation email"]) {
      expect(sendCodeError({ code: "unexpected_failure", status: 500, message }, false).reason).toBe("paused");
    }
  });

  it("offers Google only where the player can use it", () => {
    const error = { code: LIMIT, status: 429, message: "email rate limit exceeded" };
    expect(sendCodeError(error, true).message).toMatch(/or continue with Google/);
    expect(sendCodeError(error, false).message).not.toMatch(/Google/);
  });

  it("explains a failed bot check without the server's words", () => {
    const { message } = sendCodeError(
      { code: "captcha_failed", status: 400, message: "captcha protection: request disallowed (no captcha_token found)" },
      false,
    );
    expect(message).toMatch(/content blocker/);
    expect(message).not.toMatch(/captcha/);
  });
});

describe("cleanCode", () => {
  it("keeps only digits from a pasted code", () => {
    expect(cleanCode(" 123-456 ")).toBe("123456");
    expect(cleanCode("12345678901234")).toBe("1234567890");
    expect(cleanCode("abc")).toBe("");
  });
});
