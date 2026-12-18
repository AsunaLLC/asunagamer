import type { PuzzleResult } from "@purrhaps/core";
import { useState } from "react";
import { useAccount } from "@/lib/account";
import { AVATARS } from "@/lib/avatars";
import { playerName, withoutEmoji } from "@/lib/format";
import { type Backup, colors, parseBackup, type Profile, saveProfile, validName } from "@/lib/profile";
import { getResultStore } from "@/lib/storage";
import { AccountButton, DialogWithAccount } from "./AccountButton";
import { Avatar, avatarLabel } from "./Avatar";
import { SoundSetting } from "./SoundSetting";
import { UnitsSetting } from "./UnitsSetting";

interface Props {
  profile: Profile;
  results: PuzzleResult[];
  refresh(): void;
}

export function PlayerProfile(props: Props) {
  const [open, setOpen] = useState(false);
  const name = playerName(props.profile);
  return (
    <>
      <button
        type="button"
        className="profile-button"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        aria-label={`${name}: Open Profile`}
      >
        <Avatar player={props.profile} />
        <bdi>{name}</bdi>
      </button>
      {open && (
        <DialogWithAccount title="Your profile" centered onClose={() => setOpen(false)}>
          <ProfileEditor {...props} close={() => setOpen(false)} />
        </DialogWithAccount>
      )}
    </>
  );
}

function ProfileEditor({ profile, results, refresh, close }: Props & { close(): void }) {
  const account = useAccount();
  const [name, setName] = useState(playerName(profile));
  const [color, setColor] = useState(profile.color);
  const [avatar, setAvatar] = useState(profile.avatar);
  const [backup, setBackup] = useState<Backup | null>(null);
  const [replace, setReplace] = useState(false);
  const [message, setMessage] = useState("");
  const displayName = name.trim();

  function download() {
    const data: Backup = { format: "purrhaps-v3", profile, results };
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: "application/json" }));
    link.download = "purrhaps.json";
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }

  async function preview(file: File) {
    setMessage("");
    setBackup(null);
    setReplace(false);
    try {
      if (file.size > 10_000_000) throw new Error("Choose a backup smaller than 10 MB.");
      setBackup(parseBackup(await file.text()));
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not read that file.");
    }
  }

  function restore(data: Backup) {
    try {
      const added = getResultStore().importMissing(data.results);
      if (replace) {
        saveProfile(data.profile);
        setName(playerName(data.profile));
        setColor(data.profile.color);
        setAvatar(data.profile.avatar);
      }
      setMessage(`Added ${added} of ${data.results.length} results.${replace ? " Profile restored." : ""}`);
      setBackup(null);
    } catch {
      setMessage("Restore incomplete. Check available browser storage and try again.");
    }
    refresh();
  }

  return (
    <>
      <form className="profile-editor" onSubmit={(event) => {
        event.preventDefault();
        if (!validName(displayName)) return;
        try {
          saveProfile({ ...profile, avatar, color, displayName });
          refresh();
          close();
        } catch {
          setMessage("Could not save your profile. Check available browser storage.");
        }
      }}>
        <div className="field">
          <label htmlFor="display-name">Display name</label>
          <div className="name-row">
            <Avatar player={{ id: profile.id, avatar, color }} />
            <input id="display-name" value={name} onChange={(e) => setName(withoutEmoji(e.target.value))} maxLength={24} required />
          </div>
          {!validName(displayName) && <span role="alert">Enter a name with 1 to 24 visible characters.</span>}
        </div>
        <fieldset>
          <legend>Choose a cat</legend>
          <div className="avatar-picker">
            {AVATARS.map((id) => (
              <label key={id} title={avatarLabel(id)}>
                <input type="radio" name="avatar" aria-label={avatarLabel(id)}
                  checked={avatar === id} onChange={() => setAvatar(id)} />
                <Avatar player={{ id: profile.id, avatar: id, color }} />
              </label>
            ))}
          </div>
        </fieldset>
        <fieldset>
          <legend>Background color</legend>
          {Object.entries(colors).map(([label, value]) => (
            <label key={value}>
              <input type="radio" aria-label={label} name="color" style={{ backgroundColor: value }}
                checked={color === value} onChange={() => setColor(value)} />
            </label>
          ))}
        </fieldset>
        <button type="submit" className="primary-button" disabled={!validName(displayName)}>Save profile</button>
      </form>
      <div className="profile-account">
        <p className="muted">
          {account.status === "signed-in"
            ? "Your name and avatar stay in this browser."
            : "Your profile and results stay in this browser unless you share or download them."}
        </p>
        <AccountButton />
      </div>
      <UnitsSetting />
      <SoundSetting />
      <section className="backup" aria-labelledby="backup-heading">
        <h3 id="backup-heading">Save or restore progress</h3>
        <p className="muted">Back up your saved profile and finished scores. Boards, friends and groups stay here.</p>
        <button type="button" className="ghost-button" onClick={download}>Download backup</button>
        <label>Restore from a file
          <input type="file" accept=".json,application/json" onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) void preview(file);
            event.target.value = "";
          }} />
        </label>
        {backup && (
          <>
            <p>Found {backup.results.length} results for <bdi>{playerName(backup.profile)}</bdi>. Existing scores and games in progress take priority.</p>
            <label>
              <input type="checkbox" checked={replace} onChange={(e) => setReplace(e.target.checked)} />
              {" "}Replace my current profile with the one in this file
            </label>
            {replace && backup.profile.id !== profile.id && <p>Friends and groups stay with your old profile. Download it first to switch back later.</p>}
            <button type="button" className="primary-button" onClick={() => restore(backup)}>Restore progress</button>
          </>
        )}
      </section>
      {message && <p role="status">{message}</p>}
    </>
  );
}
