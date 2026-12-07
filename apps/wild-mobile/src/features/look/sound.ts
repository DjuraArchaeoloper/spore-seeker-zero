import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio'
import { createMMKV } from 'react-native-mmkv'

/**
 * Short synthesized SFX (assets/sfx, CC0, made by scripts/make-sfx.py), paired with the haptics. Playback only: they
 * mix with whatever else is playing and never take audio focus. The mute toggle (Me) is stored on this phone.
 */
/* eslint-disable @typescript-eslint/no-require-imports */
const SOURCES = {
  tap: require('../../../assets/sfx/tap.wav'),
  hold: require('../../../assets/sfx/hold.wav'),
  catch: require('../../../assets/sfx/catch.wav'),
  reveal: require('../../../assets/sfx/reveal.wav'),
  worldFirst: require('../../../assets/sfx/world-first.wav'),
  scanLock: require('../../../assets/sfx/scan-lock.wav'),
} as const
/* eslint-enable @typescript-eslint/no-require-imports */

export type Sound = keyof typeof SOURCES

const storage = createMMKV({ id: 'spor-wild.sound' })
const players = new Map<Sound, AudioPlayer>()
let ready = false

function setup() {
  if (ready) return
  ready = true
  // playsInSilentMode: on Android expo-audio otherwise refuses to play whenever the ringer is on vibrate or silent,
  // which is how most phones sit. Game sounds follow the media volume and WILD's own mute toggle instead.
  void setAudioModeAsync({ interruptionMode: 'mixWithOthers', playsInSilentMode: true, shouldPlayInBackground: false }).catch(() => undefined)
}

export const isMuted = () => storage.getBoolean('muted') ?? false
export function setMuted(muted: boolean) {
  storage.set('muted', muted)
  if (muted) players.forEach((player) => player.pause())
}

/** Plays a sound from the start. Silent when muted; never throws (a missing sound never breaks a catch). */
export function play(sound: Sound, volume = 1) {
  if (isMuted()) return
  try {
    setup()
    let player = players.get(sound)
    if (!player) {
      player = createAudioPlayer(SOURCES[sound])
      players.set(sound, player)
    }
    player.volume = volume
    void player.seekTo(0)
    player.play()
  } catch {
    // Sound is decoration.
  }
}

export function stop(sound: Sound) {
  players.get(sound)?.pause()
}
