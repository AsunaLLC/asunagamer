import { describe, expect, it } from "vitest";
import { authErrorMessage, cleanCode } from "./authErrors";

describe("authErrorMessage", () => {
  it("explains a wrong or expired code", () => {
    expect(authErrorMessage({ code: "otp_expired", message: "Token has expired or is invalid" })).toMatch(/code didn't work/);
  });

  it("turns the resend cooldown into plain words", () => {
    expect(
      authErrorMessage({ message: "For security purposes, you can only request this after 42 seconds." }),
    ).toBe("Wait a minute before asking for another code.");
  });

  it("covers rate limits by status", () => {
    expect(authErrorMessage({ status: 429, message: "x" })).toMatch(/Too many tries/);
  });

  it("never echoes an unknown server message", () => {
    expect(authErrorMessage({ message: "pq: relation does not exist" })).toBe("Something went wrong signing in. Try again.");
  });
});

describe("cleanCode", () => {
  it("keeps only digits from a pasted code", () => {
    expect(cleanCode(" 123-456 ")).toBe("123456");
    expect(cleanCode("12345678901234")).toBe("1234567890");
    expect(cleanCode("abc")).toBe("");
  });
});
