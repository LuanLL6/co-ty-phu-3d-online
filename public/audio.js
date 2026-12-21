// Web Audio API bus-based mixer (Master <- SFX, Music) with pitch variation
// per audio-design skill. Zero external audio files required.
class SoundFX {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.sfxGain = null;
    this.musicGain = null;
    this.muted = false;
    this.musicOn = false;
    this.musicTimer = null;
    this.noteIdx = 0;
  }

  ensure() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
      this.masterGain = this.ctx.createGain();
      this.sfxGain = this.ctx.createGain();
      this.musicGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 0.9;
      this.sfxGain.gain.value = 0.85;
      this.musicGain.gain.value = this.musicOn ? 0.22 : 0;
      this.sfxGain.connect(this.masterGain);
      this.musicGain.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  setMuted(val) {
    this.muted = Boolean(val);
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : 0.9, this.ctx.currentTime, 0.03);
    }
  }

  toggleMusic() {
    this.musicOn = !this.musicOn;
    const ctx = this.ensure();
    if (!ctx) return this.musicOn;
    this.musicGain.gain.setTargetAtTime(this.musicOn ? 0.22 : 0, ctx.currentTime, 0.15);
    if (this.musicOn && !this.musicTimer) {
      // Gentle Vietnamese pentatonic melody (C-D-E-G-A)
      const seq = [261.6, 293.7, 329.6, 392.0, 440.0, 392.0, 329.6, 293.7, 261.6, 329.6, 392.0, 523.3, 440.0, 392.0, 329.6, 293.7];
      this.musicTimer = setInterval(() => {
        if (!this.musicOn || this.muted || !this.ctx || this.ctx.state !== 'running') return;
        const f = seq[this.noteIdx % seq.length];
        this.noteIdx += 1;
        this._playOnBus(this.musicGain, f, 0.42, 'sine', 0.12, 0);
        this._playOnBus(this.musicGain, f * 0.5, 0.5, 'triangle', 0.05, 0);
      }, 480);
    } else if (!this.musicOn && this.musicTimer) {
      clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
    return this.musicOn;
  }

  _playOnBus(bus, freq, dur = 0.1, type = 'sine', vol = 0.12, delay = 0) {
    const ctx = this.ensure();
    if (!ctx || !bus) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(vol, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    osc.connect(gain);
    gain.connect(bus);
    osc.start(now);
    osc.stop(now + dur + 0.03);
  }

  tone(freq, dur = 0.1, type = 'sine', vol = 0.12, delay = 0, jitter = 0) {
    if (this.muted) return;
    const ctx = this.ensure();
    if (!ctx) return;
    const mult = jitter > 0 ? 1 + (Math.random() * 2 - 1) * jitter : 1;
    this._playOnBus(this.sfxGain, freq * mult, dur, type, vol, delay);
  }

  dice() {
    for (let i = 0; i < 6; i += 1) {
      this.tone(190 + Math.random() * 240, 0.045, 'triangle', 0.08, i * 0.055, 0.06);
    }
  }

  bounce() {
    this.tone(150, 0.07, 'triangle', 0.13, 0, 0.08);
    this.tone(310, 0.05, 'sine', 0.07, 0.01, 0.08);
  }

  hop() {
    this.tone(420, 0.055, 'sine', 0.09, 0, 0.06);
    this.tone(590, 0.04, 'sine', 0.05, 0.02, 0.06);
  }

  cash(positive = true) {
    if (positive) {
      this.tone(880, 0.09, 'triangle', 0.1, 0, 0.02);
      this.tone(1174, 0.18, 'triangle', 0.12, 0.08, 0.02);
    } else {
      this.tone(360, 0.12, 'sawtooth', 0.06, 0);
      this.tone(240, 0.16, 'sawtooth', 0.05, 0.08);
    }
  }

  buy() {
    this.tone(523, 0.08, 'triangle', 0.11, 0);
    this.tone(659, 0.08, 'triangle', 0.11, 0.07);
    this.tone(784, 0.16, 'triangle', 0.13, 0.14);
  }

  build() {
    this.tone(310, 0.08, 'square', 0.06, 0, 0.05);
    this.tone(460, 0.08, 'square', 0.06, 0.07, 0.05);
    this.tone(620, 0.14, 'triangle', 0.1, 0.14, 0.04);
  }

  card() {
    this.tone(440, 0.08, 'sine', 0.09, 0);
    this.tone(660, 0.12, 'sine', 0.09, 0.06);
  }

  jail() {
    this.tone(260, 0.18, 'sawtooth', 0.08, 0);
    this.tone(190, 0.28, 'sawtooth', 0.08, 0.18);
  }

  bid() {
    this.tone(720, 0.07, 'triangle', 0.09, 0, 0.05);
  }

  gavel() {
    this.tone(180, 0.11, 'square', 0.1, 0);
    this.tone(120, 0.16, 'square', 0.1, 0.12);
  }

  win() {
    const notes = [523, 659, 784, 1046, 784, 1046];
    notes.forEach((n, i) => this.tone(n, i === 5 ? 0.45 : 0.14, 'triangle', 0.12, i * 0.11));
  }

  cardFlip() {
    this.tone(540, 0.06, 'triangle', 0.09, 0, 0.04);
    this.tone(820, 0.09, 'sine', 0.08, 0.04, 0.04);
  }

  collision() {
    this.tone(180, 0.16, 'sawtooth', 0.13, 0);
    this.tone(110, 0.24, 'square', 0.1, 0.06);
  }

  trapBoom() {
    this.tone(130, 0.22, 'sawtooth', 0.15, 0);
    this.tone(80, 0.3, 'sawtooth', 0.12, 0.08);
    this.tone(420, 0.12, 'square', 0.06, 0.02);
  }

  skillSuccess() {
    this.tone(660, 0.08, 'triangle', 0.11, 0);
    this.tone(880, 0.09, 'triangle', 0.12, 0.06);
    this.tone(1320, 0.2, 'sine', 0.12, 0.13);
  }

  skillFail() {
    this.tone(290, 0.12, 'sawtooth', 0.09, 0);
    this.tone(180, 0.24, 'sawtooth', 0.1, 0.09);
  }
}

window.soundFX = new SoundFX();
