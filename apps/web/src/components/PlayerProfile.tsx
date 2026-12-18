import { useState } from "react";
import { useAccount } from "@/lib/account";
import { AVATARS } from "@/lib/avatars";
import { playerName, withoutEmoji } from "@/lib/format";
import { type Profile, saveProfile, validName } from "@/lib/profile";
import { AccountButton, DialogWithAccount } from "./AccountButton";
import { Avatar, avatarLabel } from "./Avatar";
import { SoundSetting } from "./SoundSetting";
import { UnitsSetting } from "./UnitsSetting";

interface Props {
  profile: Profile;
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

function ProfileEditor({ profile, refresh, close }: Props & { close(): void }) {
  const account = useAccount();
  const [name, setName] = useState(playerName(profile));
  const [avatar, setAvatar] = useState(profile.avatar);
  const [message, setMessage] = useState("");
  const displayName = name.trim();

  return (
    <>
      <form className="profile-editor" onSubmit={(event) => {
        event.preventDefault();
        if (!validName(displayName)) return;
        try {
          saveProfile({ ...profile, avatar, displayName });
          refresh();
          close();
        } catch {
          setMessage("Could not save your profile. Check available browser storage.");
        }
      }}>
        <div className="field">
          <label htmlFor="display-name">Display name</label>
          <div className="name-row">
            <Avatar player={{ id: profile.id, avatar }} />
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
                <Avatar player={{ id: profile.id, avatar: id }} />
              </label>
            ))}
          </div>
        </fieldset>
        <button type="submit" className="primary-button" disabled={!validName(displayName)}>Save profile</button>
        {message && <span role="alert">{message}</span>}
      </form>
      <div className="profile-account">
        {account.status !== "signed-in" && (
          <p className="muted">Your profile and results stay in this browser unless you share them.</p>
        )}
        <AccountButton />
      </div>
      <UnitsSetting />
      <SoundSetting />
    </>
  );
}
