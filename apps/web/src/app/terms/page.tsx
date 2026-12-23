import { pageMetadata } from "@/lib/seo";
import { LegalPage, SupportLink } from "@/components/LegalPage";
import { BASE_PATH, PREMIUM_PRICE_LABEL, SITE_NAME } from "@/lib/config";

export const metadata = pageMetadata("/terms/", `Terms · ${SITE_NAME}`, `The terms for playing ${SITE_NAME}.`);

export default function TermsPage() {
  return (
    <LegalPage title="Terms of service" updated="December 23, 2026">
      <p>
        These terms apply when you use {SITE_NAME}, a daily puzzle game run by Asuna LLC (“we”). By playing or
        creating an account, you agree to them.
      </p>

      <h2>Playing</h2>
      <p>
        Today’s three puzzles are free, and you can play them without an account. An account is free and optional: it
        keeps your results in step across devices, and you need one to buy Premium. You are responsible for keeping
        access to the email or sign-in account you use.
      </p>

      <h2>{SITE_NAME} Premium</h2>
      <p>
        Premium is an optional subscription that costs {PREMIUM_PRICE_LABEL}, in US dollars. It unlocks every past
        day, the All days page and the random game. Payments are handled by <a href="https://stripe.com">Stripe</a>.
      </p>
      <ul>
        <li>
          <b>It renews automatically.</b> You pay when you subscribe, then every month on the card or payment method
          you gave Stripe, until you cancel. If a payment fails, Premium turns off until the payment goes through.
        </li>
        <li>
          <b>You can cancel any time.</b> Open your account on the <a href={`${BASE_PATH}/`}>home page</a>, choose{" "}
          <b>Manage subscription</b> and cancel on the Stripe page that opens. If you can’t get to it, email{" "}
          <SupportLink /> and we will cancel it for you.
        </li>
        <li>
          <b>After you cancel,</b> you are not charged again, and you keep Premium until the end of the month you
          have paid for. After that, past days, All days and the random game lock again. Your results stay, and
          you can still open past days you finished, or started on the same device. You can subscribe again whenever
          you like.
        </li>
        <li>
          <b>Deleting your account</b> cancels Premium straight away, so you lose the rest of the month you paid for.
          To use it up, cancel first and delete your account later.
        </li>
        <li>
          <b>If the price changes,</b> we will email you before you are charged the new price, so you can cancel
          first. A new price never applies to a month you have already paid for.
        </li>
      </ul>

      <h2>Refunds</h2>
      <p>
        We don’t refund part of a month. If you cancel, you keep Premium until the month you paid for ends, and you
        are not charged again. If you delete your account instead, Premium ends right away and the rest of that month
        is not refunded.
      </p>
      <p>
        We do give a refund if we charged you by mistake, or where the law requires one. To ask about a payment, email{" "}
        <SupportLink />.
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
        your results freely.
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
        Questions about {SITE_NAME}, your account or a payment: <SupportLink />.
      </p>
    </LegalPage>
  );
}
