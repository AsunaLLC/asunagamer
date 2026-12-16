"use client";

import { type DailyManifest, parseManifest, ResultStore } from "@dg/core";
import { useEffect, useState } from "react";
import { Dialog } from "@/components/Dialog";
import { GameFrame } from "@/components/GameFrame";
import { gameUrl } from "@/lib/cdn";
import { BASE_PATH, CDN_BASE_URL } from "@/lib/config";
import { SimulationBanner } from "@/components/SimulationBanner";
import { currentPuzzleNumber } from "@/lib/day";
import { browserStore } from "@/lib/storage";
import "./playtest.css";

interface Playtest {
  catalog: DailyManifest[];
  manifest: DailyManifest;
  store: ResultStore;
  saved: unknown;
}

async function loadPlaytest(): Promise<Playtest> {
  const n = currentPuzzleNumber();
  const params = new URLSearchParams(window.location.search);
  const response = await fetch(`${CDN_BASE_URL}/play/${n}.json`, { cache: "no-cache" });
  if (!response.ok) throw new Error(`Cannot load games for #${n} (HTTP ${response.status}).`);
  const data: unknown = await response.json();
  if (!Array.isArray(data)) throw new Error("Invalid game list.");
  const catalog = data.map(parseManifest);
  if (catalog.some((m) => m.puzzleNumber !== n)) throw new Error("Wrong puzzle number.");
  const manifest = params.has("game") ? catalog.find((m) => m.game.id === params.get("game")) : catalog[0];
  if (!manifest) throw new Error("Game not found.");
  const store = new ResultStore(browserStore(), `dg:play:${manifest.game.id}:${manifest.game.version}`);
  return { catalog, manifest, store, saved: store.loadGameState(n) };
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

  if (error) return <p className="notice error">{error} <a href={`${BASE_PATH}/playtest/`}>Open games</a></p>;
  if (!play) return <p className="notice">Loading games…</p>;
  const { catalog, manifest, saved, store } = play;
  const { game, maxTries, puzzleNumber: n } = manifest;
  const url = (id: string) => `${BASE_PATH}/playtest/?game=${id}`;

  return (
    <main className="shell" data-puzzle-number={n}>
      <SimulationBanner />
      <header className="topbar playbar">
        <select aria-label="Choose game" value={game.id} onChange={(e) => window.location.assign(url(e.target.value))}>
          {catalog.map((m) => <option key={m.game.id} value={m.game.id}>{m.title}</option>)}
        </select>
        <nav className="actions">
          <span className="puzzle-meta">#{n}</span>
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
        <p className="muted">One score per game each day on this device. New puzzles at midnight Seattle time.</p>
        <a className="link-button" href={`${BASE_PATH}/`}>Daily puzzle</a>
      </Dialog>
    </main>
  );
}
