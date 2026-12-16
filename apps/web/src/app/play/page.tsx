"use client";

import { type DailyManifest, parseManifest, puzzleNumberForLocalDate, type ResultStore } from "@dg/core";
import { useEffect, useState } from "react";
import { Dialog } from "@/components/Dialog";
import { GameFrame } from "@/components/GameFrame";
import { gameUrl } from "@/lib/cdn";
import { BASE_PATH, CDN_BASE_URL } from "@/lib/config";
import { getResultStore } from "@/lib/storage";

interface Playtest {
  catalog: DailyManifest[];
  manifest: DailyManifest;
  store: ResultStore;
  saved: unknown;
  today: number;
}

async function loadPlaytest(): Promise<Playtest> {
  const today = puzzleNumberForLocalDate();
  const params = new URLSearchParams(window.location.search);
  const requested = Number(params.get("n"));
  const n = Number.isInteger(requested) && requested > 0 && requested <= today ? requested : today;
  const response = await fetch(`${CDN_BASE_URL}/play/${n}.json`, { cache: "no-cache" });
  if (!response.ok) throw new Error(`Cannot load games for #${n} (HTTP ${response.status}).`);
  const data: unknown = await response.json();
  if (!Array.isArray(data)) throw new Error("Invalid game list.");
  const catalog = data.map(parseManifest);
  if (catalog.some((m) => m.puzzleNumber !== n)) throw new Error("Wrong puzzle number.");
  const manifest = params.has("game") ? catalog.find((m) => m.game.id === params.get("game")) : catalog[0];
  if (!manifest) throw new Error("Game not found.");
  const store = getResultStore(`dg:play:${manifest.game.id}:${manifest.game.version}`);
  return { catalog, manifest, store, saved: store.loadGameState(n), today };
}

export default function Play() {
  const [play, setPlay] = useState<Playtest>();
  const [error, setError] = useState("");
  const [help, setHelp] = useState(false);
  const [score, setScore] = useState("");

  useEffect(() => {
    let active = true;
    loadPlaytest().then((p) => {
      if (!active) return;
      setPlay(p);
      setScore(p.store.get(p.manifest.puzzleNumber)?.shareBody ?? "");
    }).catch((err: Error) => {
      if (active) setError(err.message);
    });
    return () => { active = false; };
  }, []);

  if (error) return <p className="notice error">{error} <a href={`${BASE_PATH}/play/`}>Open games</a></p>;
  if (!play) return <p className="notice">Loading games…</p>;
  const { catalog, manifest, saved, store, today } = play;
  const { game, maxTries, puzzleNumber: n } = manifest;
  const url = (id: string, day: number) => `${BASE_PATH}/play/?game=${id}&n=${day}`;

  return (
    <main className="shell">
      <header className="topbar playbar">
        <select aria-label="Choose game" value={game.id} onChange={(e) => window.location.assign(url(e.target.value, n))}>
          {catalog.map((m) => <option key={m.game.id} value={m.game.id}>{m.title}</option>)}
        </select>
        <nav className="actions">
          <select aria-label="Puzzle number" value={n} onChange={(e) => window.location.assign(url(game.id, Number(e.target.value)))}>
            {Array.from({ length: today }, (_, i) => <option key={i} value={today - i}>#{today - i}</option>)}
          </select>
          <button className="icon-button" aria-label="How to play" onClick={() => setHelp(true)}>?</button>
        </nav>
      </header>
      <section className="stage">
        <GameFrame
          src={gameUrl(game)} puzzleNumber={n} maxTries={maxTries} puzzle={manifest.puzzle} savedState={saved}
          onState={(state) => store.saveGameState(n, state)}
          onError={setError}
          onComplete={(result) => {
            const recorded = store.record({
              ...result, puzzleNumber: n, gameId: game.id, maxTries, completedAt: new Date().toISOString(),
            });
            setScore(recorded.shareBody);
          }}
        />
      </section>
      {score && <footer className="play-score" role="status">{score}</footer>}
      <Dialog open={help} title={`How to play ${manifest.title}`} onClose={() => setHelp(false)}>
        <p>{manifest.rules}</p>
        <p className="muted">One score per game each day on this device. Pick another puzzle number to practice.</p>
        <a className="link-button" href={`${BASE_PATH}/`}>Daily puzzle</a>
      </Dialog>
    </main>
  );
}
