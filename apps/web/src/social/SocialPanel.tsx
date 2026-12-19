"use client";

import type { PuzzleResult } from "@purrhaps/core";
import { useMemo, useState } from "react";
import { Avatar } from "../components/Avatar";
import { groupName, playerName, withoutEmoji } from "../lib/format";
import { compare, compatible, formatScore, joinGroup, samePuzzle, setFriend, type Game } from "./book";
import { FriendBoard } from "./FriendBoard";
import type { Player, Score } from "./links";
import { useBook } from "./useBook";
import styles from "./social.module.css";

interface Props {
  profile: Player;
  today: number;
  results: PuzzleResult[];
  placement: "landing" | "result";
  /** Today's puzzles in play order (null when today isn't published, undefined while unknown). */
  games?: readonly Game[] | null;
}

export function SocialPanel(props: Props) {
  return <Panel key={`${props.profile.id}:${props.today}`} {...props} />;
}

/** A puzzle's name for social copy: the title at play time, or one made from the game id. */
export function puzzleName(gameId: string, games?: readonly Game[] | null, result?: PuzzleResult): string {
  const title = withoutEmoji(result?.gameTitle ?? games?.find((g) => g.game.id === gameId)?.title ?? "").trim();
  return title || gameId.split("-").map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(" ");
}

function Panel({ profile, today, results, placement, games }: Props) {
  const landing = placement === "landing";
  const owns = useMemo(() => results.filter((r) => r.puzzleNumber === today), [results, today]);
  const known = useMemo(() => {
    if (games !== undefined || !owns.length) return games;
    return owns.map((r) => ({ puzzleNumber: today, game: { id: r.gameId }, maxTries: r.maxTries }));
  }, [games, owns, today]);
  const social = useBook(profile.id, today, landing, known);
  const { book, update, invite, dismissInvite, notice, setNotice, warning } = social;
  const [scope, setScope] = useState("");
  if (!book) return null;

  const challenges = book.contacts.flatMap(({ player, friend, scores }) => {
    const todays = scores.filter((s) => {
      if (s.puzzleNumber !== today) return false;
      const own = owns.find((o) => samePuzzle(o, s));
      return !own || compatible(own, s);
    });
    return todays.length ? [{ player, friend, scores: todays }] : [];
  });
  if (!landing && (!owns.length || !challenges.length)) return null;

  const knownGroup = book.groups.find((g) => g.group.id === invite?.group.id);
  const alreadyJoined = invite && knownGroup?.members.includes(invite.player.id);

  function accept() {
    if (!invite || !update((current) => joinGroup(current, invite.group, invite.player))) return;
    setScope(invite.group.id);
    setNotice("Group saved here. Send an invite back so they can add you too.");
    dismissInvite();
  }

  return (
    <section className={styles.panel} aria-label={landing ? "Social play" : "Challenge results"}>
      {warning && <p role="alert">{warning}</p>}
      {notice && <p role="status">{notice}</p>}
      {invite && (
        <div className={styles.lead}>
          {!alreadyJoined && <Avatar player={invite.player} small />}
          <strong>
            {alreadyJoined ? "Already in " : <><bdi>{playerName(invite.player)}</bdi> invited you to </>}
            <bdi>{groupName(knownGroup?.group ?? invite.group)}</bdi>
          </strong>
          {!alreadyJoined && <p>Save this group and its inviter on this device only.</p>}
          <div className={styles.actions}>
            {!alreadyJoined && (
              <button type="button" className="primary-button" onClick={accept}>
                {knownGroup ? "Add to group" : "Join group"}
              </button>
            )}
            <button type="button" className="text-button" onClick={dismissInvite}>
              {alreadyJoined ? "Dismiss" : "Not now"}
            </button>
          </div>
        </div>
      )}
      {challenges.map(({ player, friend, scores }) => (
        <div key={player.id} className={styles.lead}>
          <div className={styles.actions}>
            <div>
              <Avatar player={player} small />
              <strong><bdi>{playerName(player)}</bdi> challenged you</strong>
              {scores.map((score) => {
                const own = owns.find((o) => samePuzzle(o, score));
                const name = puzzleName(score.gameId, known, own);
                return own
                  ? <Comparison key={score.gameId} name={name} own={own} score={score} />
                  : <p key={score.gameId}>Finish {name} to compare scores.</p>;
              })}
            </div>
            {!friend && (
              <button type="button" className="ghost-button"
                onClick={() => update((current) => setFriend(current, player.id, true))}>
                Add friend
              </button>
            )}
          </div>
          <small>{friend ? "Saved as a friend on this device." : "Adding a friend only saves them here."}</small>
        </div>
      ))}
      {landing && (
        <FriendBoard
          profile={profile} today={today} results={results} owns={owns} games={known} book={book} update={update}
          scope={scope} setScope={setScope}
        />
      )}
    </section>
  );
}

function Comparison({ name, own, score }: { name: string; own: Score; score: Score }) {
  const label = { win: "You won", loss: "They won", tie: "It’s a tie" }[compare(own, score)];
  return <p>{name}: <b>{label}</b> · You {formatScore(own)} vs. them {formatScore(score)}</p>;
}
