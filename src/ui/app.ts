import type { GameState } from '../core/engine'
import {
  tick, pulse, autoEchoTick, moveSentry, buyUpgrade, upgradeCost, UPGRADES,
  setAutoEcho, applyOfflineProgress, createGame, hazardsAtSentry,
  type UpgradeId,
} from '../core/engine'
import { exportSave, importSave, saveToStorage, loadFromStorage, SAVE_KEY } from '../core/save'
import { CavernRenderer } from './renderer'
import { AudioDriver } from './audio'

export class EchoForgeUI {
  private state: GameState
  private renderer!: CavernRenderer
  private canvas!: HTMLCanvasElement
  private raf = 0
  private lastTs = 0
  private lastSave = 0
  private root: HTMLElement
  private audio = new AudioDriver()
  private lastHazardKind = 'none'
  private lastLoot = 0
  private lastDeaths = 0

  // DOM refs
  private hpBar!: HTMLDivElement
  private energyBar!: HTMLDivElement
  private hpText!: HTMLSpanElement
  private energyText!: HTMLSpanElement
  private coinsEl!: HTMLSpanElement
  private lootEl!: HTMLSpanElement
  private depthEl!: HTMLSpanElement
  private timeEl!: HTMLSpanElement
  private deathsEl!: HTMLSpanElement
  private statusEl!: HTMLDivElement
  private upgradeList!: HTMLDivElement
  private upgradeSig = ''
  private autoBtn!: HTMLButtonElement
  private pulseBtn!: HTMLButtonElement
  private muteBtn!: HTMLButtonElement

  constructor(root: HTMLElement, seed: string | number = 'echoforge') {
    this.root = root
    // One-time migration from the legacy key
    const LEGACY_KEY = 'echoforge-save'
    if (!localStorage.getItem(SAVE_KEY) && localStorage.getItem(LEGACY_KEY)) {
      const legacy = loadFromStorage(localStorage, LEGACY_KEY)
      if (legacy) { saveToStorage(localStorage, legacy.state, SAVE_KEY, legacy.savedAt ?? Date.now()); localStorage.removeItem(LEGACY_KEY) }
    }
    const loaded = loadFromStorage(localStorage, SAVE_KEY)
    if (loaded) {
      this.state = loaded.state
      // offline progress
      if (loaded.savedAt) {
        const elapsed = Math.max(0, (Date.now() - loaded.savedAt) / 1000)
        if (elapsed > 5) {
          const summary = applyOfflineProgress(this.state, elapsed)
          const capped = summary.seconds < elapsed
          this.showToast(`Welcome back! +${summary.coins} coins, +${summary.loot} loot (${Math.floor(summary.seconds)}s away${capped ? ', capped' : ''})`)
        }
      }
    } else {
      this.state = this.freshGame(seed)
    }
    this.build()
    this.renderer = new CavernRenderer(this.canvas)
    this.resize()
    window.addEventListener('resize', () => this.resize())
    this.bindInput()
    this.lastTs = performance.now()
    this.raf = requestAnimationFrame(this.loop)
  }

  private freshGame(seed: string | number): GameState {
    return createGame(seed)
  }

  private build() {
    this.root.innerHTML = `
      <div class="ef-shell">
        <header class="ef-header">
          <h1>EchoForge</h1>
          <div class="ef-stats">
            <span>Depth <b id="ef-depth">1</b></span>
            <span>Time <b id="ef-time">0:00</b></span>
            <span>Deaths <b id="ef-deaths">0</b></span>
            <span>Coins <b id="ef-coins">0</b></span>
            <span>Loot <b id="ef-loot">0</b></span>
          </div>
        </header>
        <div class="ef-main">
          <div class="ef-canvas-wrap">
            <canvas id="ef-canvas"></canvas>
            <div class="ef-toast" id="ef-toast"></div>
          </div>
          <aside class="ef-panel">
            <div class="ef-bars">
              <div class="ef-bar-row"><label>HP</label><div class="ef-bar hp"><div id="ef-hp"></div></div><span id="ef-hp-text"></span></div>
              <div class="ef-bar-row"><label>EN</label><div class="ef-bar energy"><div id="ef-energy"></div></div><span id="ef-energy-text"></span></div>
            </div>
            <div class="ef-status" id="ef-status">Safe zone</div>
            <div class="ef-controls">
              <button id="ef-pulse" class="ef-btn primary">Pulse (12 EN)</button>
              <button id="ef-auto" class="ef-btn">Auto-echo: OFF</button>
              <button id="ef-mute" class="ef-btn">Sound: ON</button>
            </div>
            <div class="ef-hint" id="ef-hint">Click/drag on the cavern to move the sentry.</div>
            <div class="ef-upgrades">
              <h2>Upgrades</h2>
              <div id="ef-upgrade-list"></div>
            </div>
            <div class="ef-io">
              <button id="ef-export" class="ef-btn small">Export save</button>
              <button id="ef-import" class="ef-btn small">Import save</button>
              <button id="ef-reset" class="ef-btn small danger">Reset</button>
            </div>
          </aside>
        </div>
      </div>`
    this.canvas = this.root.querySelector('#ef-canvas') as HTMLCanvasElement
    this.hpBar = this.root.querySelector('#ef-hp') as HTMLDivElement
    this.energyBar = this.root.querySelector('#ef-energy') as HTMLDivElement
    this.hpText = this.root.querySelector('#ef-hp-text') as HTMLSpanElement
    this.energyText = this.root.querySelector('#ef-energy-text') as HTMLSpanElement
    this.coinsEl = this.root.querySelector('#ef-coins') as HTMLSpanElement
    this.lootEl = this.root.querySelector('#ef-loot') as HTMLSpanElement
    this.depthEl = this.root.querySelector('#ef-depth') as HTMLSpanElement
    this.timeEl = this.root.querySelector('#ef-time') as HTMLSpanElement
    this.deathsEl = this.root.querySelector('#ef-deaths') as HTMLSpanElement
    this.statusEl = this.root.querySelector('#ef-status') as HTMLDivElement
    this.upgradeList = this.root.querySelector('#ef-upgrade-list') as HTMLDivElement
    this.autoBtn = this.root.querySelector('#ef-auto') as HTMLButtonElement
    this.pulseBtn = this.root.querySelector('#ef-pulse') as HTMLButtonElement
    this.muteBtn = this.root.querySelector('#ef-mute') as HTMLButtonElement

    this.pulseBtn.addEventListener('click', () => this.doPulse())
    this.autoBtn.addEventListener('click', () => {
      setAutoEcho(this.state, !this.state.autoEcho)
      this.autoBtn.textContent = `Auto-echo: ${this.state.autoEcho ? 'ON' : 'OFF'}`
      this.autoBtn.classList.toggle('active', this.state.autoEcho)
    })
    this.autoBtn.textContent = `Auto-echo: ${this.state.autoEcho ? 'ON' : 'OFF'}`
    this.autoBtn.classList.toggle('active', this.state.autoEcho)

    this.muteBtn.addEventListener('click', () => {
      this.audio.setMuted(!this.audio.muted)
      this.muteBtn.textContent = `Sound: ${this.audio.muted ? 'OFF' : 'ON'}`
      this.muteBtn.classList.toggle('active', !this.audio.muted)
    })
    this.muteBtn.textContent = 'Sound: ON'
    this.muteBtn.classList.add('active')

    this.root.querySelector('#ef-export')!.addEventListener('click', () => {
      const data = exportSave(this.state)
      const blob = new Blob([data], { type: 'application/json' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url; a.download = 'echoforge-save.json'; a.click()
      URL.revokeObjectURL(url)
      this.showToast('Save exported')
    })
    this.root.querySelector('#ef-import')!.addEventListener('click', () => {
      const input = document.createElement('input')
      input.type = 'file'; input.accept = 'application/json'
      input.onchange = () => {
        const file = input.files?.[0]
        if (!file) return
        file.text().then(text => {
          try {
            this.state = importSave(text).state
            this.showToast('Save imported')
          } catch (e) {
            this.showToast('Import failed: ' + (e as Error).message)
          }
        })
      }
      input.click()
    })
    this.root.querySelector('#ef-reset')!.addEventListener('click', () => {
      if (!confirm('Reset save and start over?')) return
      localStorage.removeItem(SAVE_KEY)
      this.state = this.freshGame('echoforge')
      this.showToast('New game started')
    })
  }

  private bindInput() {
    const canvas = this.canvas
    let dragging = false
    const setFromEvent = (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect()
      const x = (e.clientX - rect.left) / rect.width
      const y = (e.clientY - rect.top) / rect.height
      moveSentry(this.state, x, y)
    }
    canvas.addEventListener('pointerdown', e => { dragging = true; canvas.setPointerCapture(e.pointerId); setFromEvent(e) })
    canvas.addEventListener('pointermove', e => { if (dragging) setFromEvent(e) })
    canvas.addEventListener('pointerup', () => { dragging = false })
    window.addEventListener('keydown', e => {
      if (e.code === 'Space') { e.preventDefault(); this.doPulse() }
    })
  }

  private doPulse() {
    const result = pulse(this.state)
    if (result.reason === 'ok') {
      this.audio.pulse(this.state.sentry.pulsePower)
      this.renderer.addPulse(this.state.sentryPos.x, this.state.sentryPos.y, result.radius)
      if (result.revealed > 0) this.showToast(`Revealed ${result.revealed} zone${result.revealed > 1 ? 's' : ''}!`)
    } else if (result.reason === 'cooldown') {
      this.showToast('Echo cooling down…')
    } else {
      this.showToast('Not enough energy')
    }
  }

  private showToast(msg: string) {
    const toast = this.root.querySelector('#ef-toast') as HTMLDivElement
    toast.textContent = msg
    toast.classList.add('show')
    clearTimeout((this as { _toastTimer?: number })._toastTimer)
    ;(this as { _toastTimer?: number })._toastTimer = window.setTimeout(() => toast.classList.remove('show'), 2600)
  }

  private resize() {
    if (this.renderer) this.renderer.resize()
  }

  private loop = (ts: number) => {
    const dt = Math.min(0.1, (ts - this.lastTs) / 1000)
    this.lastTs = ts
    tick(this.state, dt)
    autoEchoTick(this.state)
    this.checkSoundEvents()
    this.renderer.render(this.state, dt)
    this.updateHud()
    this.lastSave += dt
    if (this.lastSave > 2) {
      this.lastSave = 0
      saveToStorage(localStorage, this.state, SAVE_KEY)
    }
    this.raf = requestAnimationFrame(this.loop)
  }

  private checkSoundEvents() {
    const s = this.state
    const { heat, pressure } = this.hazards()
    const kind = heat > 0 && pressure > 0 ? 'both' : heat > 0 ? 'heat' : pressure > 0 ? 'pressure' : 'none'
    if (kind !== 'none' && kind !== this.lastHazardKind) this.audio.hazardWarning(kind as 'heat' | 'pressure' | 'both')
    this.lastHazardKind = kind
    if (s.loot > this.lastLoot) this.audio.loot()
    this.lastLoot = s.loot
    if (s.deaths > this.lastDeaths) this.audio.death()
    this.lastDeaths = s.deaths
  }

  private updateHud() {
    const s = this.state
    const hpPct = (s.sentry.hp / s.sentry.maxHp) * 100
    const enPct = (s.sentry.energy / s.sentry.maxEnergy) * 100
    this.hpBar.style.width = `${hpPct}%`
    this.energyBar.style.width = `${enPct}%`
    this.hpText.textContent = `${Math.ceil(s.sentry.hp)}/${s.sentry.maxHp}`
    this.energyText.textContent = `${Math.floor(s.sentry.energy)}/${s.sentry.maxEnergy}`
    this.coinsEl.textContent = String(Math.floor(s.echoCoins))
    this.lootEl.textContent = String(s.loot)
    this.depthEl.textContent = String(s.depth)
    const m = Math.floor(s.time / 60), sec = Math.floor(s.time % 60)
    this.timeEl.textContent = `${m}:${sec.toString().padStart(2, '0')}`
    this.deathsEl.textContent = String(s.deaths)

    // status
    const { heat, pressure } = this.hazards()
    let status = 'Safe zone'
    let cls = 'safe'
    if (heat > 0 && pressure > 0) { status = `Heat ${(heat * 100).toFixed(0)}% + Pressure ${(pressure * 100).toFixed(0)}%`; cls = 'danger' }
    else if (heat > 0) { status = `Heat ${(heat * 100).toFixed(0)}%`; cls = 'heat' }
    else if (pressure > 0) { status = `Pressure ${(pressure * 100).toFixed(0)}%`; cls = 'pressure' }
    if (s.time < s.invulnerableUntil) status = 'Respawning…'
    this.statusEl.textContent = status
    this.statusEl.className = `ef-status ${cls}`

    // upgrades (rebuild only on state change)
    const sig = UPGRADES.map(d => {
      const lvl = s.upgrades[d.id] ?? 0
      const cost = upgradeCost(s, d.id)
      return `${d.id}:${lvl}:${cost}:${s.echoCoins >= cost ? 1 : 0}`
    }).join('|')
    if (sig !== this.upgradeSig) {
      this.upgradeSig = sig
      this.renderUpgrades()
    }
  }

  private renderUpgrades() {
    const s = this.state
    this.upgradeList.innerHTML = ''
    for (const def of UPGRADES) {
      const level = s.upgrades[def.id] ?? 0
      const cost = upgradeCost(s, def.id)
      const maxed = level >= def.maxLevel
      const row = document.createElement('div')
      row.className = 'ef-upgrade'
      row.innerHTML = `
        <div class="ef-upgrade-info">
          <div class="ef-upgrade-name">${def.name} <span class="ef-lvl">Lv ${level}${maxed ? ' MAX' : ''}</span></div>
          <div class="ef-upgrade-desc">${def.description}</div>
        </div>
        <button class="ef-btn small" ${maxed || s.echoCoins < cost ? 'disabled' : ''}>${maxed ? '—' : `${cost}c`}</button>`
      const btn = row.querySelector('button')!
      btn.addEventListener('click', () => {
        if (buyUpgrade(s, def.id as UpgradeId)) { this.audio.upgrade(); this.showToast(`${def.name} → Lv ${s.upgrades[def.id]}`) }
      })
      this.upgradeList.appendChild(row)
    }
  }

  private hazards() {
    return hazardsAtSentry(this.state)
  }

  destroy() {
    cancelAnimationFrame(this.raf)
    saveToStorage(localStorage, this.state, SAVE_KEY)
  }
}
