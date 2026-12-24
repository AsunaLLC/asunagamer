import { pageMetadata } from "@/lib/seo";
import { LegalPage, SupportLink } from "@/components/LegalPage";
import { BASE_PATH, SITE_NAME } from "@/lib/config";

export const metadata = pageMetadata("/privacy/", `Privacy · ${SITE_NAME}`,
  `What ${SITE_NAME} stores about you, where, and how to delete it.`);

export default function PrivacyPage() {
  return (
    <LegalPage title="Privacy policy" updated="December 24, 2026">
      <p>
        {SITE_NAME} is a daily puzzle game run by Asuna LLC (“we”). This page explains what we keep about you.
        The short version: without an account, everything stays in your browser. With one, we keep your email address
        and your finished puzzle results so your streak follows you. If you buy Premium, Stripe takes the payment and we
        never see your full card number. We count anonymous usage, without cookies or
        any id, to see how the site is doing. We have no ads and no tracking cookies, and we never sell your data.
      </p>

      <h2>Playing without an account</h2>
      <p>
        Your results, boards in progress, profile name and cat avatar are saved in your browser’s
        local storage on your device. They are not sent to us. Clearing your browser’s site data deletes them.
      </p>
      <p>
        When you share a score, the message includes your results and a link to the home page.
        The link contains no scores or profile information.
      </p>

      <h2>Playing with an account</h2>
      <p>Signing in is optional. If you do, we store:</p>
      <ul>
        <li>
          <b>Your account:</b> your email address and how you signed in. If you sign in with Google or Apple, they
          also share the basic profile you allow, such as your name and profile picture link. We only use it to sign
          you in.
        </li>
        <li>
          <b>Your finished puzzles:</b> which puzzle, the outcome, tries and score, the share text, and when you
          finished. Half-played boards are not uploaded.
        </li>
        <li>
          <b>Security logs:</b> sign-in times and IP addresses, kept by our database provider to protect accounts.
        </li>
      </ul>
      <p>
        We use this only to sign you in and to show your results and streak on every device you use. Our database
        and sign-in provider is <a href="https://supabase.com/privacy">Supabase</a>, which stores the data in the
        United States. Nobody else can read your results: the database only returns rows to the account that owns
        them.
      </p>
      <p>
        When you open sign-in, Cloudflare Turnstile checks that you’re not a bot, so bots can’t use up our sign-in
        emails. Your browser connects to Cloudflare, which processes technical details such as your IP address and
        browser type to tell people from bots, and to improve that detection. It doesn’t run if you play without
        opening sign-in. See the{" "}
        <a href="https://www.cloudflare.com/turnstile-privacy-policy/">Turnstile Privacy Addendum</a>.
      </p>
      <p>
        If you sign in with an emailed code, <a href="https://resend.com/legal/privacy-policy">Resend</a> delivers
        that email for us, so it receives your email address and the message.
      </p>
      <p>
        {SITE_NAME}’s use of information received from Google APIs follows the{" "}
        <a href="https://developers.google.com/terms/api-services-user-data-policy">
          Google API Services User Data Policy
        </a>
        , including its Limited Use requirements.
      </p>

      <h2>Paying for Premium</h2>
      <p>
        Premium is sold through Link, which is part of Stripe. You pay on Stripe’s own pages. You type your card
        details there, not on {SITE_NAME}, and we never see or store your full card number.
      </p>
      <ul>
        <li>
          <b>What Stripe and Link receive:</b> from us, your email address, your account’s internal id and what you
          are buying. From you, your name, billing address and payment details. They also keep a record of your
          orders, subscription and refunds.
        </li>
        <li>
          <b>How they use it:</b> to take payments, send receipts, answer support and refund requests, prevent fraud
          and pay tax, which includes sharing data with tax authorities. They decide how they use this data under
          their own policies: <a href="https://link.com/privacy">Link’s</a> and{" "}
          <a href="https://stripe.com/privacy">Stripe’s</a>.
        </li>
        <li>
          <b>What we store:</b> Stripe’s id for you as a customer and for your subscription, the subscription’s
          status, and when the month you paid for ends. We use this to turn Premium on and off.
        </li>
        <li>
          <b>What we can look up in Stripe:</b> your name, payments, billing details, and the type and last four digits of
          your card, so we can help with a payment.
        </li>
      </ul>
      <p>
        Deleting your account cancels Premium straight away and deletes what we store about it. Stripe keeps its own
        record of you as a customer and of past payments. You can ask Link to delete its data about you, which also
        cancels Premium.
      </p>

      <h2>Anonymous usage statistics</h2>
      <p>
        To see how many people play, which puzzles work and when something breaks, your browser sends us short,
        anonymous notes as you use the site: which page you opened, that a puzzle loaded, started or finished (with
        its score), that you shared, signed in or started to buy Premium, and error messages. Each note also says whether this browser
        has played before, its current streak and the site that linked you here (the site’s name only, never the
        page).
      </p>
      <p>
        These notes carry no name, email, account, device id or cookie, so they can’t be tied to you or to each
        other. We keep them for 90 days, then only daily totals. If your browser sends Global Privacy Control or Do
        Not Track, it sends none. During unusually heavy traffic, we may drop some notes to protect the service;
        this never affects play. They are stored with <a href="https://supabase.com/privacy">Supabase</a>, like accounts.
      </p>

      <h2>Feedback you send</h2>
      <p>
        If you press <b>Send</b> under “Something off? Tell us”, we store your feedback (what you picked, your
        optional comment, which game and puzzle it’s about, and your account if you’re signed in) to improve the games.
        Only we can read it. It’s stored with <a href="https://supabase.com/privacy">Supabase</a> for 180 days,
        and deleting your account deletes it too.
      </p>

      <h2>Deleting your data</h2>
      <p>
        Open your account on the <a href={`${BASE_PATH}/`}>home page</a> and choose <b>Delete account</b>. This
        immediately deletes your account and every result saved in it, and cancels Premium if you have it. Signing out removes your results from that
        browser. To remove guest data, clear this site’s data in your browser.
      </p>

      <h2>Hosting</h2>
      <p>
        The site is hosted on Cloudflare Pages. Cloudflare logs requests, including your IP address, to deliver and
        protect the site, and its Web Analytics counts visits and page speed without cookies; see the{" "}
        <a href="https://www.cloudflare.com/privacypolicy/">Cloudflare Privacy Policy</a>.
      </p>

      <h2>Children</h2>
      <p>
        {SITE_NAME} is not directed at children under 13, and we do not knowingly create accounts for them. If you
        believe a child has created one, contact us and we will delete it.
      </p>

      <h2>Changes and contact</h2>
      <p>
        If we change this policy we will update this page and its date. For questions or requests, email{" "}
        <SupportLink />. Cloudflare passes your message on to our inbox, and we use it only to help you.
      </p>
    </LegalPage>
  );
}
