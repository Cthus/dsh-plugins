# notification-sound

Plays a short chime when a session turn finishes, with the on/off switch right
beside the session model selector and the full set of options in Settings.

![The speaker toggle beside the model selector](../../screenshots/notification-sound-composer.png)

## Where the controls live

- **Composer tool row** — a speaker button immediately before the model
  selector. Waves mean on, a slash means off; hovering explains the click
  ("Turn off the notification sound").
- **Settings → General → Notification sound** — the complete preference row:
  the same on/off switch, the chime tone (`Low` / `Mid` / `High`), a volume
  slider, and a `Preview` button. Choosing a tone previews it immediately; the
  volume previews on release when the sound is on.

Both controls share one preference, stored in the browser:

| Key | Meaning |
|---|---|
| `localStorage: dsh.notification-sound.enabled` | `on` / `off`, default on |
| `localStorage: dsh.notification-sound.tone` | `low` / `mid` / `high`, default `mid` |
| `localStorage: dsh.notification-sound.volume` | 0–100, default 100 |

Turning the sound on plays one preview chime, which also unlocks browser audio.

## When it sounds

The Client watches the session status table DSH already publishes and chimes
when a session's running state goes from active to idle, so a finished turn
produces one chime. The watcher is a frame-wide, invisible occupant, so it keeps
working while Settings, Plugins, or another main panel covers the conversation,
and it covers a turn that ran in a background session. A turn that ends after a
failure or a manual stop also chimes, because the status table reports one
idle transition; rapid back-to-back changes collapse into one sound. The sound
is synthesized with Web Audio, so the plugin ships no audio file and works
offline.

## Changing the voicings in code

The Settings row chooses among the presets in `client.js`; the notes themselves
stay editable there. `TONE_PRESETS` holds three voicings, and `low`/`mid`/`high`
each have `harmonic` (the quiet octave added for body) plus notes:

```js
{ frequency: 1046.5, at: 0, length: 0.55, peak: 0.16 }
```

`frequency` is Hz (A4 = 440; `440 * 2 ** (semitones / 12)`), `at` and `length`
are seconds, and `peak` is the note's 0–1 gain before the volume multiplier.
After saving, reload the Client module (toggle this plugin off and on again, or
reload the page).

## Limitations

- Preferences are per browser, not synchronized through Host settings.
- The volume ceiling is the synthesized chime's own level; 100% is quiet by
  design.
- The chime needs Web Audio. Browsers that block audio until a user gesture
  stay silent until the first click or key press in the page.
