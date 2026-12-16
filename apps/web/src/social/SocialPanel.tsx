"use client";

import type { PuzzleResult } from "@purrhaps/core";
import { useMemo, useState } from "react";
import { groupName, playerName } from "../lib/format";
import { compare, compatible, formatScore, joinGroup, setFriend, type Game } from "./book";
import { FriendBoard } from "./FriendBoard";
import type { Player, Score } from "./links";
import { useBook } from "./useBook";
import styles from "./social.module.css";

interface Props {
  profile: Player;
  today: number;
  results: PuzzleResult[];
  placement: "landing" | "result";
  manifest?: Game | null;
}

export function SocialPanel(props: Props) {
  return <Panel key={`${props.profile.id}:${props.today}`} {...props} />;
}

function Panel({ profile, today, results, placement, manifest }: Props) {
  const landing = placement === "landing";
  const own = results.find((r) => r.puzzleNumber === today);
  const game = useMemo(() => {
    if (manifest !== undefined || !own) return manifest;
    return { puzzleNumber: today, game: { id: own.gameId }, maxTries: own.maxTries };
  }, [manifest, own, today]);
  const social = useBook(profile.id, today, landing, game);
  const { book, update, invite, dismissInvite, notice, setNotice, warning } = social;
  const [scope, setScope] = useState("");
  if (!book) return null;

  const challenges = book.contacts.flatMap(({ player, friend, scores }) => {
    const score = scores.find((s) => s.puzzleNumber === today);
    if (!score || (own && !compatible(own, score))) return [];
    return [{ player, friend, score }];
  });
  if (!landing && (!own || !challenges.length)) return null;

  const known = book.groups.find((g) => g.group.id === invite?.group.id);
  const alreadyJoined = invite && known?.members.includes(invite.player.id);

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
          <strong>
            {alreadyJoined ? "Already in " : <><bdi>{playerName(invite.player)}</bdi> invited you to </>}
            <bdi>{groupName(known?.group ?? invite.group)}</bdi>
          </strong>
          {!alreadyJoined && <p>Save this group and its inviter on this device only.</p>}
          <div className={styles.actions}>
            {!alreadyJoined && (
              <button type="button" className="primary-button" onClick={accept}>
                {known ? "Add to group" : "Join group"}
              </button>
            )}
            <button type="button" className="text-button" onClick={dismissInvite}>
              {alreadyJoined ? "Dismiss" : "Not now"}
            </button>
          </div>
        </div>
      )}
      {challenges.map(({ player, friend, score }) => (
        <div key={player.id} className={styles.lead}>
          <div className={styles.actions}>
            <div>
              <strong><bdi>{playerName(player)}</bdi> challenged you</strong>
              {own ? <Comparison own={own} score={score} /> : <p>Finish #{today} to compare scores.</p>}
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
          profile={profile} today={today} results={results} own={own} book={book} update={update}
          scope={scope} setScope={setScope}
        />
      )}
    </section>
  );
}

function Comparison({ own, score }: { own: Score; score: Score }) {
  const label = { win: "You won", loss: "They won", tie: "It’s a tie" }[compare(own, score)];
  return <p><b>{label}</b> · You {formatScore(own)} vs. them {formatScore(score)}</p>;
}
