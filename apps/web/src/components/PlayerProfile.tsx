import { useState } from "react";
import { useAccount } from "@/lib/account";
import { AVATARS } from "@/lib/avatars";
import { withoutEmoji } from "@/lib/format";
import { type Profile, saveProfile, validName } from "@/lib/profile";
import { AccountButton, DialogWithAccount, SignInSection } from "./AccountButton";
import { Avatar, avatarLabel } from "./Avatar";
import { SoundSetting } from "./SoundSetting";
import { UnitsSetting } from "./UnitsSetting";

interface Props {
  profile: Profile;
  refresh(): void;
}

export function PlayerProfile(props: Props) {
  const [open, setOpen] = useState(false);
  const name = props.profile.displayName;
  return (
    <>
      <button
        type="button"
        className="profile-button"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        aria-label={`${name}: Open Profile`}
      >
        <Avatar id={props.profile.avatar} />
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
  const [name, setName] = useState(profile.displayName);
  const [avatar, setAvatar] = useState(profile.avatar);
  const [message, setMessage] = useState("");
  const displayName = name.trim();

  return (
    <>
      <SignInSection />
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
            <Avatar id={avatar} />
            <input
              id="display-name"
              value={name}
              onChange={(e) => setName(withoutEmoji(e.target.value))}
              maxLength={24}
              required
              autoComplete="nickname"
              aria-invalid={!validName(displayName) || undefined}
              aria-describedby={validName(displayName) ? undefined : "display-name-error"}
            />
          </div>
          {!validName(displayName) && <span id="display-name-error" role="alert">Enter a name with 1 to 24 visible characters.</span>}
        </div>
        <fieldset>
          <legend>Choose a cat</legend>
          <div className="avatar-picker">
            {AVATARS.map((id) => (
              <label key={id} title={avatarLabel(id)}>
                <input type="radio" name="avatar" aria-label={avatarLabel(id)}
                  checked={avatar === id} onChange={() => setAvatar(id)} />
                <Avatar id={id} />
              </label>
            ))}
          </div>
        </fieldset>
        <button type="submit" className="primary-button" disabled={!validName(displayName)}>Save profile</button>
        {message && <span role="alert">{message}</span>}
      </form>
      {account.status === "signed-in" && <AccountButton />}
      <UnitsSetting />
      <SoundSetting />
    </>
  );
}
