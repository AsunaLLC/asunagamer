import { Landing } from "@/components/Landing";
import { IS_STAGING, SITE_NAME, SITE_TAGLINE } from "@/lib/config";
import { absolute, pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata("/", `${SITE_NAME} · Three free daily puzzles`, SITE_TAGLINE);

export default function Home() {
  if (IS_STAGING) return <Landing />;
  const publisher = { "@id": absolute("/#publisher") };
  const game = { "@id": absolute("/#game") };
  const data = {
    "@context": "https://schema.org",
    "@graph": [
      { ...publisher, "@type": "Organization", name: "Asuna LLC" },
      { "@type": "WebSite", name: SITE_NAME, url: absolute("/"), publisher, mainEntity: game },
      {
        ...game,
        "@type": "VideoGame",
        name: SITE_NAME,
        description: SITE_TAGLINE,
        url: absolute("/"),
        image: absolute("/share.png"),
        gamePlatform: "Web browser",
        genre: "Puzzle",
        publisher,
      },
    ],
  };
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, "\\u003c") }} />
      <Landing />
    </>
  );
}
