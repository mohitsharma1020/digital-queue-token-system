let audio: AudioContext | undefined

// Browsers require a tap before they allow audio, especially after a reload.
export function enableSound() {
  if (!window.AudioContext) return
  try {
    audio ??= new AudioContext()
    if (audio.state !== 'running') void audio.resume().catch(() => {})
  } catch { /* The visual call still works without audio. */ }
}

export function soundReady() {
  return audio?.state === 'running'
}

export function alertVisitor(early = false) {
  navigator.vibrate?.(early ? 180 : [300, 150, 300])
  if (!audio || !soundReady()) return
  const tone = audio.createOscillator()
  const volume = audio.createGain()
  const now = audio.currentTime
  tone.frequency.value = early ? 660 : 880
  volume.gain.setValueAtTime(0.2, now)
  volume.gain.exponentialRampToValueAtTime(0.001, now + 0.9)
  tone.connect(volume).connect(audio.destination)
  tone.start()
  tone.stop(now + 0.9)
}
