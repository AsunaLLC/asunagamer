import { useState, type FormEvent } from "react";
import { groupName, playerName, withoutEmoji } from "../lib/format";
import { shareInvite } from "../lib/share";
import { formatScore, history, joinGroup, setFriend, setMember, standings, type Book } from "./book";
import { isGroup, type Player, type Score } from "./links";
import styles from "./social.module.css";

interface Props {
  profile: Player;
  today: number;
  results: Score[];
  own?: Score;
  book: Book;
  update: (edit: (current: Book) => Book) => boolean | undefined;
  scope: string;
  setScope: (id: string) => void;
}

export function FriendBoard({ profile, today, results, own, book, update, scope, setScope }: Props) {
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
          <p>{own ? "Wins rank by fewest tries. All losses tie." : "Finish today’s puzzle to reveal scores and ranks."}</p>
          <ol className={styles.list}>
            {standings(profile, own, members).map(({ player, score, rank }) => {
              const contact = members.find((c) => c.player.id === player.id);
              const record = contact && history(results, contact, today);
              return (
                <li key={player.id}>
                  <div className={styles.row}>
                    {own && <span className={styles.rank}>{rank ?? "–"}</span>}
                    <span className={styles.dot} style={{ backgroundColor: player.color }} />
                    <bdi>{contact ? playerName(player) : "You"}</bdi>
                    {own && (score ? <b>{formatScore(score)}</b> : <small>No score</small>)}
                  </div>
                  {contact && record && (
                    <details>
                      <summary>Head-to-head with <bdi>{playerName(player)}</bdi></summary>
                      <p>{record.matches.length > 0
                        ? `Your record: ${record.tally.win} won · ${record.tally.loss} lost · ${record.tally.tie} tied`
                        : "No puzzles with both scores yet."}</p>
                      {record.matches.slice(0, 5).map(({ own, score }) => (
                        <small key={own.puzzleNumber}>
                          #{own.puzzleNumber} · You {formatScore(own)} vs. them {formatScore(score)}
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
                    </details>
                  )}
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
