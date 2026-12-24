import { useState } from "react";
import { useAccount } from "@/lib/account";
import { AVATARS } from "@/lib/avatars";
import { withoutEmoji } from "@/lib/format";
import { type Profile, saveProfile, validName } from "@/lib/profile";
import { AccountDialog, preloadAccount, preloadOn } from "./OnDemand";
import { AccountSection, DialogWithAccount, usePrefetchProviders } from "./AccountButton";
import { Avatar, avatarLabel } from "./Avatar";
import { SoundSetting } from "./SoundSetting";
import { UnitsSetting } from "./UnitsSetting";

interface Props {
  profile: Profile;
  refresh(): void;
}

/**
 * The header's player. Guests get only a Sign in button: the name, cat and
 * profile belong to signed-in players (a ringed, badged cat with "Signed in"
 * under the name). With accounts switched off, everyone keeps a local profile.
 * Hidden (not removed) while the session loads, so nothing visible moves.
 */
export function PlayerProfile(props: Props) {
  const account = useAccount();
  const [open, setOpen] = useState(false);
  const [signInOpen, setSignInOpen] = useState(false);
  const name = props.profile.displayName;
  const signedIn = account.status === "signed-in";
  usePrefetchProviders(account.status === "guest");
  return (
    <>
      <div className="header-player" data-pending={account.status === "loading" || undefined}>
        {account.status === "guest" ? (
          <button type="button" className="primary-button header-signin" aria-haspopup="dialog" {...preloadOn(preloadAccount)} onClick={() => setSignInOpen(true)}>
            Sign in
          </button>
        ) : (
        <button
          type="button"
          className="profile-button"
          data-signed-in={signedIn || undefined}
          onClick={() => setOpen(true)}
          aria-haspopup="dialog"
          aria-label={signedIn ? `${name} Signed in: Open Profile` : `${name}: Open Profile`}
        >
          <span className="profile-portrait">
            <Avatar id={props.profile.avatar} />
            {signedIn && (
              <svg className="profile-badge" viewBox="0 0 16 16" aria-hidden="true" focusable="false">
                <circle cx="8" cy="8" r="7" />
                <path d="M4.5 8.3l2.2 2.2 4.8-4.8" />
              </svg>
            )}
          </span>
          <span className="profile-text">
            <bdi>{name}</bdi>
            {/* A space between them, so the name read from the text is "River Signed in", as the label says (the grid drops it from layout). */}
            {signedIn && " "}
            {signedIn && <span className="profile-status">Signed in</span>}
          </span>
        </button>
        )}
      </div>
      {signInOpen && <AccountDialog open onClose={() => setSignInOpen(false)} />}
      {open && (
        <DialogWithAccount title="Your profile" centered onClose={() => setOpen(false)}>
          <ProfileEditor {...props} close={() => setOpen(false)} />
        </DialogWithAccount>
      )}
    </>
  );
}

function ProfileEditor({ profile, refresh, close }: Props & { close(): void }) {
  const [name, setName] = useState(profile.displayName);
  const [avatar, setAvatar] = useState(profile.avatar);
  const [message, setMessage] = useState("");
  const displayName = name.trim();

  return (
    <>
      <AccountSection />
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
      <UnitsSetting />
      <SoundSetting />
    </>
  );
}
