import { useState, type FormEvent } from "react";
import { Avatar } from "../components/Avatar";
import { groupName, playerName, withoutEmoji } from "../lib/format";
import { shareInvite } from "../lib/share";
import type { PuzzleResult } from "@purrhaps/core";
import { formatScore, history, joinGroup, setFriend, setMember, standings, type Book, type Game } from "./book";
import { isGroup, type Player, type Score } from "./links";
import { puzzleName } from "./SocialPanel";
import styles from "./social.module.css";

interface Props {
  profile: Player;
  today: number;
  results: Score[];
  /** The player's finished puzzles today, in play order. */
  owns: PuzzleResult[];
  games?: readonly Game[] | null;
  book: Book;
  update: (edit: (current: Book) => Book) => boolean | undefined;
  scope: string;
  setScope: (id: string) => void;
}

export function FriendBoard({ profile, today, results, owns, games, book, update, scope, setScope }: Props) {
  const [creating, setCreating] = useState(false);
  const [message, setMessage] = useState("");
  const selected = book.groups.find(({ group }) => group.id === scope);
  const friends = book.contacts.filter((c) => c.friend);
  const members = selected ? book.contacts.filter((c) => selected.members.includes(c.player.id)) : friends;
  const available = friends.filter((c) => !members.includes(c));

  function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!crypto.randomUUID) {
      setMessage("Use a secure browser connection to create a group.");
      return;
    }
    const name = String(new FormData(event.currentTarget).get("name")).trim();
    const group = { name, id: crypto.randomUUID() };
    if (!isGroup(group)) {
      setMessage("Use a group name of 1 to 32 characters without control characters.");
      return;
    }
    if (update((current) => joinGroup(current, group))) {
      setMessage("");
      setScope(group.id);
      setCreating(false);
    }
  }

  async function invite() {
    if (!selected) return;
    const outcome = await shareInvite(profile, selected.group);
    setMessage({ copied: "Invite copied!", shared: "Invite shared.", failed: "Invite not shared. Try again." }[outcome]);
  }

  function leave() {
    if (!selected) return;
    if (update((current) => ({ ...current, groups: current.groups.filter((g) => g.group.id !== scope) }))) {
      setScope("");
      setMessage("Group removed from this device.");
    }
  }

  return (
    <div className={styles.board}>
      <div className={styles.actions}>
        <h2>Friends &amp; groups</h2>
        <button type="button" className="text-button" aria-expanded={creating}
          onClick={() => { setCreating(!creating); setMessage(""); }}>
          {creating ? "Cancel" : "New group"}
        </button>
      </div>
      {creating && (
        <form className={styles.actions} onSubmit={create}>
          <input aria-label="Group name" name="name" placeholder="Group name" maxLength={32} required
            onChange={(e) => { e.target.value = withoutEmoji(e.target.value); }} />
          <button className="primary-button" type="submit">Create</button>
        </form>
      )}
      {message && <p role="status">{message}</p>}
      {book.groups.length > 0 && (
        <div className={styles.actions}>
          <select aria-label="Show standings for" value={selected?.group.id ?? ""}
            onChange={(e) => { setScope(e.target.value); setMessage(""); }}>
            <option value="">All friends</option>
            {book.groups.map(({ group }) => <option key={group.id} value={group.id}>{groupName(group)}</option>)}
          </select>
          {selected && <button type="button" className="ghost-button" onClick={invite}>Share invite</button>}
        </div>
      )}
      {selected && (
        <>
          <p>Swap invite links to add each other. Each link includes just the group and the sender, not the roster.</p>
          {available.length > 0 && (
            <select aria-label="Add a friend to this group" value="" onChange={(e) => {
              const id = e.target.value;
              update((current) => setMember(current, scope, id, true));
            }}>
              <option value="" disabled>Add a friend to this group</option>
              {available.map(({ player }) => <option key={player.id} value={player.id}>{playerName(player)}</option>)}
            </select>
          )}
        </>
      )}
      {members.length === 0 ? (
        <p>{selected ? "It’s just you here so far." : "Open someone’s challenge link to add them as a friend."}</p>
      ) : (
        <>
          <h3>Standings · #{today}</h3>
          <p>{owns.length ? "Wins rank by fewest tries. All losses tie." : "Finish one of today’s puzzles to reveal scores and ranks."}</p>
          {owns.map((own) => (
            <div key={own.gameId}>
              {owns.length > 1 || (games?.length ?? 0) > 1 ? <h4>{puzzleName(own.gameId, games, own)}</h4> : null}
              <ol className={styles.list}>
                {standings(profile, own, members).map(({ player, score, rank }) => (
                  <li key={player.id}>
                    <div className={styles.row}>
                      <span className={styles.rank}>{rank ?? "–"}</span>
                      <Avatar player={player} small />
                      <bdi>{player.id === profile.id ? "You" : playerName(player)}</bdi>
                      {score ? <b>{formatScore(score)}</b> : <small>No score</small>}
                    </div>
                  </li>
                ))}
              </ol>
            </div>
          ))}
          <ol className={styles.list}>
            {members.map((contact) => {
              const { player } = contact;
              const record = history(results, contact, today);
              return (
                <li key={player.id}>
                  <section className={styles.versus} aria-label={`Head-to-head with ${playerName(player)}`}>
                    <h4><Avatar player={player} small />Head-to-head with <bdi>{playerName(player)}</bdi></h4>
                    <p>{record.matches.length > 0
                      ? `Your record: ${record.tally.win} won · ${record.tally.loss} lost · ${record.tally.tie} tied`
                      : "No puzzles with both scores yet."}</p>
                    {record.matches.slice(0, 5).map(({ own, score }) => (
                      <small key={`${own.puzzleNumber}:${own.gameId}`}>
                        #{own.puzzleNumber} · {puzzleName(own.gameId, games, own as PuzzleResult)} · You {formatScore(own)} vs. them {formatScore(score)}
                      </small>
                    ))}
                    <div className={styles.actions}>
                      <button type="button" className="text-button"
                        onClick={() => update((current) => setFriend(current, player.id, !contact.friend))}>
                        {contact.friend ? "Remove friend" : "Add friend"}
                      </button>
                      {selected && (
                        <button type="button" className="text-button"
                          onClick={() => update((current) => setMember(current, scope, player.id, false))}>
                          Remove from group
                        </button>
                      )}
                    </div>
                  </section>
                </li>
              );
            })}
          </ol>
        </>
      )}
      <small>
        Friends and groups stay on this device. Swap result links each day to compare.
        Only shared scores count, and links aren’t verified.
      </small>
      {selected && <button type="button" className="text-button" onClick={leave}>Leave group</button>}
    </div>
  );
}
