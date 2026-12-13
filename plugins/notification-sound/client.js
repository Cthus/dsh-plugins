/**
 * dsh-notification-sound — browser half.
 *
 * Plays a short Web Audio chime when a session turn finishes, with two places
 * to control it:
 *
 * - a compact speaker toggle in `conversation.input.right` (the composer tool
 *   row entry rendered immediately before the model selector);
 * - a preference row in `settings.general.item` (Settings → General) with the
 *   on/off switch, the chime tone, a volume slider, and a preview button.
 *
 * Turn completion is read from the standard `useSessionStatus` slot prop, so
 * every session the Host reports is covered, including one running in the
 * background while another main panel is open. The watcher itself is an
 * invisible root-scoped occupant of `shell.overlay`. When the status table is
 * unavailable the current session's own `running` flag (standard `useSession`
 * prop) is used instead.
 *
 * Enabled, tone, and volume are browser preferences stored in localStorage:
 * they are shared by all sessions of that browser and kept in step across
 * windows. The tone presets still live in this file so the actual voicings
 * stay editable.
 */

window.__ModuleLoader__.load({
  id: '@local/dsh-notification-sound',
  factory(require) {
    const React = require('react')
    const h = React.createElement

    /** Client locale namespace for this plugin. */
    const NS = 'dsh-notification-sound'
    /** Browser preference keys. */
    const ENABLED_KEY = 'dsh.notification-sound.enabled'
    const TONE_KEY = 'dsh.notification-sound.tone'
    const VOLUME_KEY = 'dsh.notification-sound.volume'
    /** Element ids of the Settings row controls. */
    const VOLUME_FIELD_ID = 'dsh-notification-sound-volume'

    const DICTS = {
      en: {
        'toggle.label': 'Notification sound',
        'toggle.turnOn': 'Turn on the notification sound',
        'toggle.turnOff': 'Turn off the notification sound',
        'settings.title': 'Notification sound',
        'settings.hint': 'Plays a chime when a session turn finishes. The same switch sits beside the model selector in the composer.',
        'settings.toggle': 'Notification sound',
        'settings.tone': 'Tone',
        'settings.volume': 'Volume',
        'settings.preview': 'Preview',
        'tone.low': 'Low',
        'tone.mid': 'Mid',
        'tone.high': 'High',
      },
      zh: {
        'toggle.label': '通知提示音',
        'toggle.turnOn': '开启通知提示音',
        'toggle.turnOff': '关闭通知提示音',
        'settings.title': '通知提示音',
        'settings.hint': '会话回合结束时播放一声提示音。输入框的模型选择器旁也有同一个开关。',
        'settings.toggle': '通知提示音',
        'settings.tone': '音色',
        'settings.volume': '音量',
        'settings.preview': '试听',
        'tone.low': '低频',
        'tone.mid': '中频',
        'tone.high': '高频',
      },
    }

    // ---------------------------------------------------------------------
    // Built-in voicings
    // ---------------------------------------------------------------------

    /**
     * The three chime voicings; the Settings row picks one. Notes are sine
     * pairs and `harmonic` is the quiet octave added for body (0 removes it).
     *
     * - low:  C5 523.25 → G5 783.99, longer and warmer
     * - mid:  C6 1046.5 → G6 1567.98, the default
     * - high: G6 1567.98 → D7 2349.32, shorter and brighter
     */
    const TONE_PRESETS = {
      low: {
        harmonic: 0.3,
        notes: [
          { frequency: 523.25, at: 0, length: 0.75, peak: 0.2 },
          { frequency: 783.99, at: 0.16, length: 0.85, peak: 0.13 },
        ],
      },
      mid: {
        harmonic: 0.22,
        notes: [
          { frequency: 1046.5, at: 0, length: 0.55, peak: 0.16 },
          { frequency: 1567.98, at: 0.13, length: 0.65, peak: 0.11 },
        ],
      },
      high: {
        harmonic: 0.15,
        notes: [
          { frequency: 1567.98, at: 0, length: 0.4, peak: 0.12 },
          { frequency: 2349.32, at: 0.1, length: 0.45, peak: 0.08 },
        ],
      },
    }
    const TONE_IDS = ['low', 'mid', 'high']

    // ---------------------------------------------------------------------
    // Preference store (localStorage-backed, shared by every mounted control)
    // ---------------------------------------------------------------------

    /** Cached values; undefined until the first read. */
    let enabledCache
    let toneCache
    let volumeCache

    /** @param {string} key - storage key. @returns {string | null} the stored value. */
    function readRaw(key) {
      try {
        return window.localStorage.getItem(key)
      } catch {
        return null
      }
    }

    /** @param {string} key - storage key. @param {string} value - value to persist. */
    function writeRaw(key, value) {
      try {
        window.localStorage.setItem(key, value)
      } catch {}
    }

    /** @returns {boolean} the stored on/off preference, on when nothing is stored. */
    function getEnabled() {
      if (enabledCache === undefined) {
        const raw = readRaw(ENABLED_KEY)
        enabledCache = raw !== 'off'
      }
      return enabledCache
    }

    /** @returns {string} the stored tone id, 'mid' when absent or unknown. */
    function getTone() {
      if (toneCache === undefined) {
        const raw = readRaw(TONE_KEY)
        toneCache = raw !== null && TONE_PRESETS[raw] !== undefined ? raw : 'mid'
      }
      return toneCache
    }

    /** @returns {number} the stored volume 0–100, 100 when absent or invalid. */
    function getVolume() {
      if (volumeCache === undefined) {
        const raw = readRaw(VOLUME_KEY)
        const parsed = raw === null ? Number.NaN : Number(raw)
        volumeCache = Number.isFinite(parsed) ? Math.min(100, Math.max(0, Math.round(parsed))) : 100
      }
      return volumeCache
    }

    const listeners = new Set()

    /** Notify every mounted control after a preference change. */
    function publish() {
      for (const listener of [...listeners]) {
        try {
          listener()
        } catch {}
      }
    }

    /**
     * Replace the on/off preference and save it; enabling plays one preview
     * chime so the user hears what was turned on and the audio context is
     * unlocked.
     * @param {boolean} next - requested value.
     */
    function setEnabled(next) {
      if (getEnabled() === next) return
      enabledCache = next
      writeRaw(ENABLED_KEY, next ? 'on' : 'off')
      publish()
      if (next) playChime()
    }

    /** @param {string} next - tone id to persist and preview. */
    function setTone(next) {
      if (TONE_PRESETS[next] === undefined || getTone() === next) return
      toneCache = next
      writeRaw(TONE_KEY, next)
      publish()
    }

    /** @param {number} next - volume 0–100 to persist. */
    function setVolume(next) {
      const parsed = Math.min(100, Math.max(0, Math.round(Number(next))))
      if (!Number.isFinite(parsed) || getVolume() === parsed) return
      volumeCache = parsed
      writeRaw(VOLUME_KEY, String(parsed))
      publish()
    }

    /** @param {() => void} listener - called after each change. */
    function subscribe(listener) {
      listeners.add(listener)
      return () => { listeners.delete(listener) }
    }

    /** @returns {boolean} the live on/off preference, re-rendering on change. */
    function useEnabled() {
      const [value, setValue] = React.useState(getEnabled)
      React.useEffect(() => subscribe(() => setValue(getEnabled())), [])
      return value
    }

    /** @returns {string} the live tone id, re-rendering on change. */
    function useTone() {
      const [value, setValue] = React.useState(getTone)
      React.useEffect(() => subscribe(() => setValue(getTone())), [])
      return value
    }

    /** @returns {number} the live volume, re-rendering on change. */
    function useVolume() {
      const [value, setValue] = React.useState(getVolume)
      React.useEffect(() => subscribe(() => setValue(getVolume())), [])
      return value
    }

    // ---------------------------------------------------------------------
    // Chime
    // ---------------------------------------------------------------------

    /** Shared audio context; created on the first sound or user gesture. */
    let audioContext = null

    /** @returns {AudioContext | null} the shared context, or null when Web Audio is unavailable. */
    function ensureAudio() {
      if (audioContext !== null) return audioContext
      try {
        const Ctor = window.AudioContext || window.webkitAudioContext
        if (typeof Ctor !== 'function') return null
        audioContext = new Ctor()
      } catch {
        audioContext = null
      }
      return audioContext
    }

    /** Create or resume the context after a user gesture so later chimes may play. */
    function unlockAudio() {
      const audio = ensureAudio()
      if (audio !== null && audio.state === 'suspended') {
        audio.resume().catch(() => {})
      }
    }

    /** Earliest time the next non-forced chime may start, so bursts collapse into one sound. */
    let nextAllowed = 0

    /**
     * Play the current chime.
     * @param {boolean} [force] - true for an explicit Preview, bypassing the
     *   burst throttle (and silencing the immediately following completion).
     */
    function playChime(force = false) {
      const now = Date.now()
      if (!force && now < nextAllowed) return
      nextAllowed = now + 1200
      const level = getVolume() / 100
      if (level <= 0) return
      const audio = ensureAudio()
      if (audio === null) return
      if (audio.state === 'suspended') audio.resume().catch(() => {})
      const voice = TONE_PRESETS[getTone()] ?? TONE_PRESETS.mid
      const master = audio.createGain()
      master.gain.value = level
      master.connect(audio.destination)
      const start = audio.currentTime + 0.02
      for (const note of voice.notes) {
        const at = start + note.at
        const end = at + note.length
        const gain = audio.createGain()
        gain.gain.setValueAtTime(0.0001, at)
        gain.gain.exponentialRampToValueAtTime(note.peak, at + 0.012)
        gain.gain.exponentialRampToValueAtTime(0.0001, end)
        gain.connect(master)
        const base = audio.createOscillator()
        base.type = 'sine'
        base.frequency.setValueAtTime(note.frequency, at)
        base.connect(gain)
        base.start(at)
        base.stop(end + 0.03)
        const octave = audio.createOscillator()
        octave.type = 'sine'
        octave.frequency.setValueAtTime(note.frequency * 2, at)
        const octaveGain = audio.createGain()
        octaveGain.gain.setValueAtTime(note.peak * voice.harmonic, at)
        octave.connect(octaveGain)
        octaveGain.connect(gain)
        octave.start(at)
        octave.stop(end + 0.03)
      }
    }

    // ---------------------------------------------------------------------
    // Turn-completion watchers
    // ---------------------------------------------------------------------

    /**
     * Watch the whole status table and report every true -> false `running`
     * transition: one turn, or one run of queued turns, finished.
     */
    function AllSessionsWatcher({ useSessionStatus, onComplete }) {
      const statuses = useSessionStatus(snapshot => snapshot)
      const previous = React.useRef(null)
      React.useEffect(() => {
        const prior = previous.current
        previous.current = statuses
        if (prior === null) return
        for (const [id, status] of statuses) {
          const before = prior.get(id)
          if (before !== undefined && before.running === true && status.running === false) {
            onComplete()
            return
          }
        }
      }, [statuses, onComplete])
      return null
    }

    /** Fallback for compositions without the status table: watch the open Session. */
    function CurrentSessionWatcher({ useSession, onComplete }) {
      const running = useSession(snapshot => snapshot.running)
      const previous = React.useRef(running)
      React.useEffect(() => {
        const before = previous.current
        previous.current = running
        if (before === true && running === false) onComplete()
      }, [running, onComplete])
      return null
    }

    /** Pick the widest available completion source for this slot. */
    function CompletionWatcher(props) {
      if (typeof props.useSessionStatus === 'function') return h(AllSessionsWatcher, props)
      if (typeof props.useSession === 'function') return h(CurrentSessionWatcher, props)
      return null
    }

    /**
     * Invisible, frame-wide notifier. It lives in a root-scoped overlay slot so
     * it stays mounted while the main panel shows Settings, Plugins, or another
     * page; a background Session finishing there still chimes.
     */
    function CompletionNotifier(props) {
      const onComplete = React.useCallback(() => {
        if (getEnabled()) playChime()
      }, [])
      return h(CompletionWatcher, {
        useSessionStatus: props.useSessionStatus,
        useSession: props.useSession,
        onComplete,
      })
    }

    // ---------------------------------------------------------------------
    // Locale
    // ---------------------------------------------------------------------

    /** Re-render on locale switch; bound translate functions read the live snapshot. */
    function useLocaleRevision(client) {
      const [, setRevision] = React.useState(0)
      React.useEffect(
        () => client.locale.subscribe(() => setRevision(value => value + 1)),
        [client],
      )
    }

    /** @returns {(key: string) => string} the bound translate function of this plugin. */
    function useTranslate(client) {
      useLocaleRevision(client)
      return client.locale.bind(NS)
    }

    // ---------------------------------------------------------------------
    // Shared pieces
    // ---------------------------------------------------------------------

    /** Speaker glyph: waves while on, a slash while muted. */
    function SpeakerIcon({ enabled }) {
      return h('svg', {
        viewBox: '0 0 16 16',
        width: 16,
        height: 16,
        'aria-hidden': true,
        focusable: 'false',
        style: { display: 'block' },
      },
        h('path', {
          d: 'M2.6 6.1h1.9l2.7-2.4a.7.7 0 0 1 1.2.53v7.54a.7.7 0 0 1-1.2.53L4.5 9.9H2.6a.8.8 0 0 1-.8-.8V6.9a.8.8 0 0 1 .8-.8Z',
          fill: 'currentColor',
        }),
        enabled
          ? h('path', {
            d: 'M10.4 5.7a3.4 3.4 0 0 1 0 4.6M12.3 3.9a6 6 0 0 1 0 8.2',
            fill: 'none',
            stroke: 'currentColor',
            strokeWidth: 1.3,
            strokeLinecap: 'round',
          })
          : h('path', {
            d: 'M2.1 13.9 13.9 2.1',
            fill: 'none',
            stroke: 'currentColor',
            strokeWidth: 1.4,
            strokeLinecap: 'round',
          }),
      )
    }

    /** The visual capsule of the Settings row's switch. */
    function Track({ on }) {
      return h('span', {
        className: 'dsh-notification-sound__track',
        'data-on': on ? '' : undefined,
      }, h('span', { className: 'dsh-notification-sound__knob' }))
    }

    /** Three-way tone chooser with radio semantics and arrow-key selection. */
    function TonePicker({ value, onSelect, t }) {
      const refs = React.useRef({})
      const move = delta => {
        const index = TONE_IDS.indexOf(value)
        const next = TONE_IDS[(index + delta + TONE_IDS.length) % TONE_IDS.length]
        onSelect(next)
        const node = refs.current[next]
        if (node) node.focus()
      }
      return h('div', {
        className: 'dsh-notification-sound__segments',
        role: 'radiogroup',
        'aria-label': t('settings.tone'),
        onKeyDown: event => {
          if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
            event.preventDefault()
            move(1)
          } else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
            event.preventDefault()
            move(-1)
          }
        },
      }, TONE_IDS.map(id => h('button', {
        key: id,
        ref: node => { refs.current[id] = node },
        type: 'button',
        role: 'radio',
        'aria-checked': value === id,
        tabIndex: value === id ? 0 : -1,
        className: 'dsh-notification-sound__segment',
        onClick: () => { onSelect(id) },
      }, t(`tone.${id}`))))
    }

    // ---------------------------------------------------------------------
    // Controls
    // ---------------------------------------------------------------------

    /** Compact speaker control beside the model selector. */
    function ToolbarToggle(props) {
      const enabled = useEnabled()
      const t = useTranslate(props.client)
      // The accessible name states the setting; aria-pressed carries the value.
      const name = t('toggle.label')
      const hint = enabled ? t('toggle.turnOff') : t('toggle.turnOn')
      return h(React.Fragment, null,
        h('button', {
          type: 'button',
          className: 'dsh-notification-sound__button',
          'data-on': enabled ? '' : undefined,
          'aria-pressed': enabled,
          'aria-label': name,
          title: hint,
          disabled: props.locked === true,
          // Keep the draft editor focused, like the composer's own tool buttons.
          onMouseDown: event => { event.preventDefault() },
          onClick: () => { setEnabled(!enabled) },
        }, h(SpeakerIcon, { enabled })),
        h('style', null, CSS),
      )
    }

    /**
     * Settings → General preference row: the on/off switch, the chime tone,
     * a volume slider, and a preview button.
     */
    function SettingsRow(props) {
      const client = props.client
      const enabled = useEnabled()
      const tone = useTone()
      const volume = useVolume()
      const t = useTranslate(client)
      return h('div', { className: 'dsh-notification-sound__settings' },
        h('style', null, CSS),
        h('div', { className: 'dsh-notification-sound__head' },
          h('div', { className: 'dsh-notification-sound__text' },
            h('div', { className: 'dsh-notification-sound__title' }, t('settings.title')),
            h('div', { className: 'dsh-notification-sound__hint' }, t('settings.hint'))),
          h('button', {
            type: 'button',
            role: 'switch',
            'aria-checked': enabled,
            'aria-label': t('settings.toggle'),
            className: 'dsh-notification-sound__track-button',
            onClick: () => { setEnabled(!enabled) },
          }, h(Track, { on: enabled }))),
        h('div', { className: 'dsh-notification-sound__field' },
          h('span', { className: 'dsh-notification-sound__field-label' }, t('settings.tone')),
          h(TonePicker, {
            value: tone,
            t,
            onSelect: id => {
              setTone(id)
              playChime(true)
            },
          }),
          h('button', {
            type: 'button',
            className: 'dsh-notification-sound__preview',
            onClick: () => { playChime(true) },
          }, t('settings.preview'))),
        h('div', { className: 'dsh-notification-sound__field' },
          h('label', { className: 'dsh-notification-sound__field-label', htmlFor: VOLUME_FIELD_ID }, t('settings.volume')),
          h('input', {
            id: VOLUME_FIELD_ID,
            type: 'range',
            min: 0,
            max: 100,
            step: 5,
            value: volume,
            className: 'dsh-notification-sound__range',
            onChange: event => { setVolume(event.target.value) },
            onPointerUp: () => { if (getEnabled()) playChime(true) },
            onKeyUp: () => { if (getEnabled()) playChime(true) },
          }),
          h('span', { className: 'dsh-notification-sound__value' }, `${volume}%`)),
      )
    }

    /** Theme-token styles; metrics copy the composer, model-menu, and Settings rows. */
    const CSS = `
.dsh-notification-sound__button{display:grid;place-items:center;flex:none;width:28px;height:28px;padding:0;border:none;border-radius:var(--dsw-radius-sm);background:transparent;color:var(--dsw-alias-label-caption);cursor:pointer;outline:none}
.dsh-notification-sound__button[data-on]{color:var(--dsw-alias-label-secondary)}
.dsh-notification-sound__button:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary)}
.dsh-notification-sound__button:focus-visible{box-shadow:0 0 0 2px var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary))}
.dsh-notification-sound__button:disabled{opacity:.5;cursor:default}
.dsh-notification-sound__track{box-sizing:border-box;position:relative;display:block;flex:none;width:36px;height:20px;padding:2px;border:0;border-radius:999px;corner-shape:round;background:var(--dsw-alias-border-l3);transition:background-color 120ms ease}
.dsh-notification-sound__track[data-on]{background:var(--dsw-alias-brand-primary)}
.dsh-notification-sound__knob{display:block;width:16px;height:16px;border-radius:50%;corner-shape:round;background:var(--dsw-alias-switch-thumb);transition:transform 120ms ease}
.dsh-notification-sound__track[data-on] .dsh-notification-sound__knob{background:var(--dsw-alias-label-primary-foreground);transform:translateX(16px)}
.dsh-notification-sound__track-button{display:flex;flex:none;padding:2px;border:none;background:transparent;cursor:pointer;outline:none;border-radius:999px}
.dsh-notification-sound__track-button:focus-visible{outline:var(--dsw-focus-ring-width) solid var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary));outline-offset:2px}
.dsh-notification-sound__track-button:disabled{opacity:.5;cursor:default}
.dsh-notification-sound__settings{display:flex;flex-direction:column;gap:14px;padding:16px 0;color:var(--dsw-alias-label-primary)}
.dsh-notification-sound__head{display:flex;align-items:flex-start;gap:16px}
.dsh-notification-sound__text{flex:1;min-width:0;display:flex;flex-direction:column;gap:4px;padding-right:24px}
.dsh-notification-sound__title{font-size:14px;font-weight:400;line-height:22px;color:var(--dsw-alias-label-primary)}
.dsh-notification-sound__hint{font-size:12px;line-height:18px;color:var(--dsw-alias-label-tertiary)}
.dsh-notification-sound__field{display:flex;align-items:center;gap:12px;flex-wrap:wrap;min-width:0}
.dsh-notification-sound__field-label{flex:0 0 40px;font-size:13px;line-height:20px;color:var(--dsw-alias-label-secondary)}
.dsh-notification-sound__segments{display:inline-flex;align-items:center;gap:2px;padding:3px;border-radius:var(--dsw-radius-md);background:var(--dsw-alias-bg-module-platform)}
.dsh-notification-sound__segment{height:26px;min-width:56px;padding:0 12px;border:none;border-radius:var(--dsw-radius-sm);background:transparent;color:var(--dsw-alias-label-secondary);font:inherit;font-size:13px;line-height:20px;cursor:pointer;outline:none}
.dsh-notification-sound__segment:hover:not([aria-checked='true']){background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary)}
.dsh-notification-sound__segment[aria-checked='true']{background:var(--dsw-alias-bg-overlay);color:var(--dsw-alias-label-primary);box-shadow:0 1px 2px rgba(0,0,0,.16)}
.dsh-notification-sound__segment:focus-visible{outline:var(--dsw-focus-ring-width) solid var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary));outline-offset:1px}
.dsh-notification-sound__preview{height:32px;padding:0 12px;border:1px solid var(--dsw-alias-border-l2);border-radius:var(--dsw-radius-md);background:transparent;color:var(--dsw-alias-label-secondary);font:inherit;font-size:13px;cursor:pointer}
.dsh-notification-sound__preview:hover{background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary)}
.dsh-notification-sound__preview:focus-visible{outline:var(--dsw-focus-ring-width) solid var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary));outline-offset:2px}
.dsh-notification-sound__range{flex:1 1 160px;min-width:120px;max-width:280px;accent-color:var(--dsw-alias-state-business-primary)}
.dsh-notification-sound__value{flex:0 0 40px;text-align:right;font-size:13px;line-height:20px;color:var(--dsw-alias-label-secondary);font-variant-numeric:tabular-nums}
@media (prefers-reduced-motion:reduce){.dsh-notification-sound__track,.dsh-notification-sound__knob{transition:none}}
`

    // ---------------------------------------------------------------------
    // Client plugin
    // ---------------------------------------------------------------------

    return {
      inject: ['slots', 'locale'],
      apply(ctx) {
        ctx.effect(
          () => ctx.locale.register(NS, DICTS),
          'dsh-notification-sound: locale dictionaries',
        )

        // Browsers only allow Web Audio after a user gesture: prepare the
        // context on the first interaction so a later completion is audible.
        ctx.effect(() => {
          if (typeof document === 'undefined') return undefined
          const unlock = () => {
            unlockAudio()
            document.removeEventListener('pointerdown', unlock, true)
            document.removeEventListener('keydown', unlock, true)
          }
          document.addEventListener('pointerdown', unlock, true)
          document.addEventListener('keydown', unlock, true)
          return () => {
            document.removeEventListener('pointerdown', unlock, true)
            document.removeEventListener('keydown', unlock, true)
          }
        }, 'dsh-notification-sound: audio unlock')

        // Another window of the same origin changed a preference.
        ctx.effect(() => {
          if (typeof window === 'undefined') return undefined
          const keys = new Set([ENABLED_KEY, TONE_KEY, VOLUME_KEY])
          const onStorage = (event) => {
            if (event.key !== null && !keys.has(event.key)) return
            enabledCache = undefined
            toneCache = undefined
            volumeCache = undefined
            publish()
          }
          window.addEventListener('storage', onStorage)
          return () => { window.removeEventListener('storage', onStorage) }
        }, 'dsh-notification-sound: preference sync')

        ctx.slots.inject('conversation.input.right', () => ctx.slots.register({
          name: 'conversation.input.right',
          id: 'notification-sound',
          order: 90,
          label: () => ctx.locale.bind(NS)('toggle.label'),
        }, props => h(ToolbarToggle, { ...props, client: ctx })))

        // Root-scoped and always mounted, so completions are reported even
        // while another main panel (Settings, Plugins, …) covers the composer.
        ctx.slots.inject('shell.overlay', () => ctx.slots.register({
          name: 'shell.overlay',
          id: 'notification-sound-watcher',
          order: 0,
        }, CompletionNotifier))

        ctx.slots.inject('settings.general.item', () => ctx.slots.register({
          name: 'settings.general.item',
          id: 'notification-sound',
          order: 20,
          label: () => ctx.locale.bind(NS)('settings.title'),
        }, props => h(SettingsRow, { ...props, client: ctx })))
      },
    }
  },
})
