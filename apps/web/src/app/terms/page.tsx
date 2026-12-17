import type { Metadata } from "next";
import { CONTACT_URL, LegalPage } from "@/components/LegalPage";
import { BASE_PATH, SITE_NAME } from "@/lib/config";

export const metadata: Metadata = {
  title: `Terms · ${SITE_NAME}`,
  description: `The terms for playing ${SITE_NAME}.`,
};

export default function TermsPage() {
  return (
    <LegalPage title="Terms of service" updated="December 17, 2026">
      <p>
        These terms apply when you use {SITE_NAME}, a daily puzzle game run by Asuna LLC (“we”). By playing or
        creating an account, you agree to them.
      </p>

      <h2>Playing</h2>
      <p>
        {SITE_NAME} is free. You can play without an account. Accounts are optional and only keep your results in step
        across devices. You are responsible for keeping access to the email or sign-in account you use.
      </p>

      <h2>Fair use</h2>
      <p>
        Don’t disrupt the service or other players: no attacking or overloading the site or its database, no
        accessing other players’ data, and no automated play meant to manipulate shared results.
      </p>

      <h2>Your data</h2>
      <p>
        The <a href={`${BASE_PATH}/privacy/`}>privacy policy</a> explains what we store and how to delete it. You can
        delete your account at any time.
      </p>

      <h2>Our content</h2>
      <p>
        The puzzles, games, artwork, the Mewtex mascot and the {SITE_NAME} name belong to Asuna LLC. You may share
        your results and challenge links freely.
      </p>

      <h2>Changes and availability</h2>
      <p>
        We may change, pause or end any part of {SITE_NAME}, including these terms; we will update this page and its
        date when we do. We may suspend accounts that break these terms.
      </p>

      <h2>No warranty</h2>
      <p>
        {SITE_NAME} is provided “as is”, without warranties of any kind. To the extent the law allows, Asuna LLC is
        not liable for any indirect or consequential loss, or for lost results or streaks.
      </p>

      <h2>Contact</h2>
      <p>
        Questions: <a href={CONTACT_URL}>contact us on GitHub</a>.
      </p>
    </LegalPage>
  );
}
