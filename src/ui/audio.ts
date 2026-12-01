// Web Audio driver for EchoForge. DOM/audio-only; core engine stays pure.
export class AudioDriver {
  private ctx: AudioContext | null = null
  private master: GainNode | null = null
  muted = false

  constructor(muted = false) {
    this.muted = muted
  }

  private ensure(): AudioContext | null {
    if (typeof window === 'undefined') return null
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!AC) return null
    if (!this.ctx) {
      this.ctx = new AC()
      this.master = this.ctx.createGain()
      this.master.gain.value = 0.5
      this.master.connect(this.ctx.destination)
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume()
    return this.ctx
  }

  setMuted(m: boolean) {
    this.muted = m
    if (this.master) this.master.gain.value = m ? 0 : 0.5
  }

  private tone(freq: number, dur: number, type: OscillatorType, vol: number, when = 0, slideTo?: number) {
    if (this.muted) return
    const ctx = this.ensure()
    if (!ctx || !this.master) return
    const t = ctx.currentTime + when
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = type
    osc.frequency.setValueAtTime(freq, t)
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur)
    gain.gain.setValueAtTime(0.0001, t)
    gain.gain.exponentialRampToValueAtTime(vol, t + 0.015)
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur)
    osc.connect(gain); gain.connect(this.master)
    osc.start(t); osc.stop(t + dur + 0.05)
  }

  pulse(power = 1) {
    const base = 220 + power * 40
    this.tone(base, 0.35, 'sine', 0.5, 0, base * 2.2)
    this.tone(base * 2, 0.22, 'triangle', 0.18, 0.02)
  }

  hazardWarning(kind: 'heat' | 'pressure' | 'both') {
    if (kind === 'heat') { this.tone(520, 0.18, 'sawtooth', 0.22, 0, 380) }
    else if (kind === 'pressure') { this.tone(180, 0.25, 'square', 0.2, 0, 120) }
    else { this.tone(520, 0.15, 'sawtooth', 0.2, 0, 380); this.tone(180, 0.22, 'square', 0.18, 0.05, 120) }
  }

  loot() {
    this.tone(660, 0.12, 'sine', 0.3)
    this.tone(880, 0.14, 'sine', 0.3, 0.09)
    this.tone(1320, 0.2, 'sine', 0.25, 0.18)
  }

  death() {
    this.tone(320, 0.5, 'sawtooth', 0.3, 0, 70)
  }

  upgrade() {
    this.tone(440, 0.1, 'triangle', 0.3)
    this.tone(660, 0.16, 'triangle', 0.3, 0.08)
  }
}
