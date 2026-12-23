import { BASE_PATH, SITE_NAME } from "@/lib/config";
import { aboutText, type Faq } from "@/lib/discovery";

/** What the site is and the common questions, always open, in the prerendered HTML. */
export function About({ gameCount, questions }: { gameCount: number; questions: readonly Faq[] }) {
  return (
    <section className="about" aria-labelledby="about-title">
      <h2 id="about-title">What is {SITE_NAME}?</h2>
      <p>{aboutText(gameCount)}</p>
      <p>
        <a href={`${BASE_PATH}/how-to-play/`}>How to play: the rules of every game</a>
      </p>
      <h2 id="faq-title">Questions</h2>
      <dl className="faq" aria-labelledby="faq-title">
        {questions.map(({ question, answer }) => (
          <div key={question}>
            <dt>{question}</dt>
            <dd>{answer}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
