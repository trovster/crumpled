const speeds = [
  { rate: 1, label: 'Normal speed' },
  { rate: 0.5, label: '½ speed' },
  { rate: 0.25, label: '¼ speed' },
] as const

export class GameSpeed {
  private selected = 0
  private impactTime = 0

  get current() {
    return this.impactTime > 0 ? speeds[2] : speeds[this.selected]
  }

  cycle() {
    // Advance from the speed on screen, even during an automatic impact slowdown.
    this.selected = (speeds.indexOf(this.current) + 1) % speeds.length
    this.impactTime = 0
  }

  impact() {
    if (this.selected === 0) this.impactTime = 0.78
  }

  advance(seconds: number) {
    this.impactTime = Math.max(0, this.impactTime - seconds)
  }
}
