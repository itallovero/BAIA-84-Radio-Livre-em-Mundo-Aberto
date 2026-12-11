// ============================================================
// BAÍA 84 — audio.js
// 100% sintetizado com Web Audio API: motor, sirene, buzina,
// colisões, passos, ambiente, UI e duas rádios com música
// gerada por sequenciador em tempo real.
// ============================================================

export class AudioSys {
  constructor(settings) {
    this.settings = settings;
    this.ctx = null; this.ready = false;
    this.station = 0; // 0=off 1=VERO FM 2=TROPIBOX
    this._stepTimer = null;
  }

  unlock() {
    if (this.ready) { this.ctx.resume?.(); return; }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AC();
      const c = this.ctx;
      this.master = c.createGain(); this.master.connect(c.destination);
      this.sfxBus = c.createGain(); this.sfxBus.connect(this.master);
      this.musicBus = c.createGain(); this.musicBus.connect(this.master);
      this._applyVolumes();
      this._buildAmbient();
      this.ready = true;
    } catch (e) { console.warn('Audio indisponível:', e); }
  }

  _applyVolumes() {
    if (!this.ctx) return;
    this.master.gain.value = (this.settings.volume / 100) * 0.9;
    this.musicBus.gain.value = this.settings.music / 100;
  }
  applySettings() { this._applyVolumes(); this._engineVolUpdate?.(); }

  // ---------- primitivas ----------
  _noiseBuffer(len = 0.6) {
    const c = this.ctx, n = Math.floor(c.sampleRate * len);
    const buf = c.createBuffer(1, n, c.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    return buf;
  }

  blip(freq = 660, dur = 0.07, type = 'square', vol = 0.18) {
    if (!this.ready) return;
    const c = this.ctx, t = c.currentTime;
    const o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.value = freq;
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g); g.connect(this.sfxBus);
    o.start(t); o.stop(t + dur + 0.02);
  }

  // ---------- colisão ----------
  crash(strength = 1) {
    if (!this.ready) return;
    const c = this.ctx, t = c.currentTime;
    const s = Math.min(strength, 2.5);
    const src = c.createBufferSource(); src.buffer = this._noiseBuf || (this._noiseBuf = this._noiseBuffer(0.5));
    const f = c.createBiquadFilter(); f.type = 'lowpass';
    f.frequency.setValueAtTime(600 + s * 500, t);
    f.frequency.exponentialRampToValueAtTime(120, t + 0.28);
    const g = c.createGain();
    g.gain.setValueAtTime(0.5 * s, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
    src.connect(f); f.connect(g); g.connect(this.sfxBus);
    src.start(t); src.stop(t + 0.35);
    // "metalinha"
    const o = c.createOscillator(), og = c.createGain();
    o.type = 'triangle'; o.frequency.setValueAtTime(180 + Math.random() * 120, t);
    o.frequency.exponentialRampToValueAtTime(60, t + 0.15);
    og.gain.setValueAtTime(0.22 * s, t); og.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
    o.connect(og); og.connect(this.sfxBus); o.start(t); o.stop(t + 0.22);
  }

  punch() {
    if (!this.ready) return;
    const c = this.ctx, t = c.currentTime;
    const src = c.createBufferSource(); src.buffer = this._noiseBuf || (this._noiseBuf = this._noiseBuffer(0.3));
    const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 300; f.Q.value = 1.2;
    const g = c.createGain();
    g.gain.setValueAtTime(0.5, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
    src.connect(f); f.connect(g); g.connect(this.sfxBus);
    src.start(t); src.stop(t + 0.14);
  }

  footstep(run) {
    if (!this.ready) return;
    const c = this.ctx, t = c.currentTime;
    const src = c.createBufferSource(); src.buffer = this._noiseBuf || (this._noiseBuf = this._noiseBuffer(0.2));
    const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 900;
    const g = c.createGain();
    g.gain.setValueAtTime(run ? 0.11 : 0.07, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.07);
    src.connect(f); f.connect(g); g.connect(this.sfxBus);
    src.start(t); src.stop(t + 0.08);
  }

  cash() { this.blip(880, .06, 'sine', .2); setTimeout(() => this.blip(1320, .09, 'sine', .2), 70); }
  uiOk() { this.blip(520, .05); this.blip(780, .06); }
  uiBack() { this.blip(340, .07); }
  star() { this.blip(1560, .1, 'sawtooth', .12); setTimeout(() => this.blip(1240, .12, 'sawtooth', .12), 90); }
  jingle() {
    const seq = [523, 659, 784, 1047];
    seq.forEach((f, i) => setTimeout(() => this.blip(f, .16, 'triangle', .22), i * 110));
  }
  fail() {
    const seq = [392, 330, 262];
    seq.forEach((f, i) => setTimeout(() => this.blip(f, .2, 'sawtooth', .14), i * 140));
  }

  // ---------- buzina ----------
  horn(on) {
    if (!this.ready) return;
    if (on && !this._horn) {
      const c = this.ctx, t = c.currentTime;
      const g = c.createGain(); g.gain.value = 0.14; g.connect(this.sfxBus);
      const o1 = c.createOscillator(), o2 = c.createOscillator();
      o1.type = o2.type = 'square';
      o1.frequency.value = 440; o2.frequency.value = 554;
      o1.connect(g); o2.connect(g); o1.start(t); o2.start(t);
      this._horn = { o1, o2, g };
    } else if (!on && this._horn) {
      this._horn.o1.stop(); this._horn.o2.stop();
      this._horn.g.disconnect();
      this._horn = null;
    }
  }

  // ---------- motor do veículo do jogador ----------
  engineStart() {
    if (!this.ready || this._eng) return;
    const c = this.ctx, t = c.currentTime;
    const g = c.createGain(); g.gain.value = 0.0001;
    const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 900; f.Q.value = 2;
    const o1 = c.createOscillator(); o1.type = 'sawtooth'; o1.frequency.value = 60;
    const o2 = c.createOscillator(); o2.type = 'square'; o2.frequency.value = 90;
    const og1 = c.createGain(); og1.gain.value = .5;
    const og2 = c.createGain(); og2.gain.value = .28;
    o1.connect(og1); o2.connect(og2);
    og1.connect(f); og2.connect(f);
    f.connect(g); g.connect(this.sfxBus);
    o1.start(t); o2.start(t);
    this._eng = { o1, o2, f, g };
    this._engineVolUpdate = () => { if (this._eng) this._eng.g.gain.value = 0.16 * (this.settings.volume / 100) * 0.9 + 0.001; };
    this._engineVolUpdate();
  }

  engineStop() {
    if (!this._eng) return;
    const { o1, o2, g } = this._eng;
    try { o1.stop(); o2.stop(); } catch (e) {}
    g.disconnect();
    this._eng = null;
    this._engineVolUpdate = null;
  }

  engineUpdate(speed01, throttle) {
    if (!this._eng) return;
    const rpm = 55 + speed01 * 320 + (throttle ? 26 : 0);
    const t = this.ctx.currentTime;
    this._eng.o1.frequency.linearRampToValueAtTime(rpm, t + 0.08);
    this._eng.o2.frequency.linearRampToValueAtTime(rpm * 1.5, t + 0.08);
    this._eng.f.frequency.linearRampToValueAtTime(500 + speed01 * 2400, t + 0.1);
  }

  // ---------- sirene ----------
  siren(on) {
    if (!this.ready) return;
    if (on && !this._siren) {
      const c = this.ctx, t = c.currentTime;
      const o = c.createOscillator(); o.type = 'triangle';
      const g = c.createGain(); g.gain.value = 0.055;
      const lfo = c.createOscillator(); lfo.type = 'square'; lfo.frequency.value = 1.6;
      const lg = c.createGain(); lg.gain.value = 130;
      lfo.connect(lg); lg.connect(o.frequency);
      o.frequency.value = 760;
      o.connect(g); g.connect(this.sfxBus);
      o.start(t); lfo.start(t);
      this._siren = { o, g, lfo, lg };
    } else if (!on && this._siren) {
      const { o, g, lfo } = this._siren;
      try { o.stop(); lfo.stop(); } catch (e) {}
      g.disconnect();
      this._siren = null;
    }
  }

  // ---------- ambiente (hum da cidade) ----------
  _buildAmbient() {
    const c = this.ctx, t = c.currentTime;
    const src = c.createBufferSource();
    src.buffer = this._noiseBuffer(2);
    src.loop = true;
    const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 300;
    const g = c.createGain(); g.gain.value = 0.035;
    src.connect(f); f.connect(g); g.connect(this.sfxBus);
    src.start(t);
  }

  // ============================================================
  // RÁDIO — sequenciador procedural
  // ============================================================
  cycleStation() {
    this.station = (this.station + 1) % 3;
    if (this.station === 0) this._stopRadio(); else this._startRadio();
    return this.station;
  }
  setStation(s) {
    if (s === this.station) return;
    this.station = s;
    if (s === 0) this._stopRadio(); else this._startRadio();
  }

  _startRadio() {
    if (!this.ready || this._radioTimer) return;
    this._radioStep = 0;
    this._radioNext = this.ctx.currentTime + 0.1;
    this._radioTimer = setInterval(() => this._scheduleRadio(), 80);
    this._radioNodes = [];
  }
  _stopRadio() {
    if (this._radioTimer) { clearInterval(this._radioTimer); this._radioTimer = null; }
    for (const n of (this._radioNodes || [])) { try { n.stop?.(); n.disconnect?.(); } catch (e) {} }
    this._radioNodes = [];
  }

  _scheduleRadio() {
    const c = this.ctx;
    const bpm = this.station === 1 ? 104 : 96;
    const spb = 60 / bpm / 2; // 8ths
    while (this._radioNext < c.currentTime + 0.25) {
      this._playRadioStep(this._radioStep % 32, this._radioNext);
      this._radioStep++;
      this._radioNext += spb;
    }
  }

  _radioNote(freq, t, dur, type, vol, filt) {
    const c = this.ctx;
    const o = c.createOscillator(); o.type = type; o.frequency.value = freq;
    const g = c.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    let out = g;
    if (filt) {
      const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = filt;
      o.connect(f); f.connect(g);
    } else o.connect(g);
    g.connect(this.musicBus);
    o.start(t); o.stop(t + dur + .02);
    this._radioNodes.push(o);
    if (this._radioNodes.length > 40) this._radioNodes.shift();
  }

  _radioKick(t, vol = .5) {
    const c = this.ctx;
    const o = c.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(130, t);
    o.frequency.exponentialRampToValueAtTime(38, t + 0.12);
    const g = c.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
    o.connect(g); g.connect(this.musicBus);
    o.start(t); o.stop(t + 0.24);
    this._radioNodes.push(o);
  }

  _radioHat(t, vol = .08) {
    const c = this.ctx;
    const src = c.createBufferSource(); src.buffer = this._noiseBuf || (this._noiseBuf = this._noiseBuffer(0.15));
    src.playbackRate.value = 1.8;
    const f = c.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 6000;
    const g = c.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.05);
    src.connect(f); f.connect(g); g.connect(this.musicBus);
    src.start(t); src.stop(t + 0.06);
    this._radioNodes.push(src);
  }

  _playRadioStep(step, t) {
    if (this.station === 1) {
      // ===== VERO FM — synthwave (Am F C G, 110 BPM) =====
      const chords = [[220, 261.6, 329.6], [174.6, 220, 261.6], [130.8, 164.8, 196], [196, 246.9, 293.7]];
      const bar = Math.floor(step / 8) % 4;
      const ch = chords[bar];
      if (step % 8 === 0) { // pad
        for (const f of ch) this._radioNote(f, t, 1.4, 'sawtooth', .045, 900);
        this._radioNote(ch[0] / 2, t, 1.4, 'sawtooth', .04, 700);
      }
      const bassSeq = [0, 0, 7, 0, 0, 5, 3, 0];
      const bf = ch[0] / 2 * Math.pow(2, bassSeq[step % 8] / 12);
      if (step % 2 === 0) this._radioNote(bf, t, .22, 'square', .10, 500);
      if (step % 4 === 0) this._radioKick(t, .5);
      this._radioHat(t, step % 4 === 2 ? .1 : .05);
      // lead esparso
      if (step % 16 === 14 || step % 16 === 6) this._radioNote(ch[2] * 2, t, .3, 'triangle', .05);
    } else {
      // ===== TROPIBOX — groove praiano (Dm G Am A#, 96 BPM) =====
      const chords = [[146.8, 220, 293.7], [196, 246.9, 293.7], [220, 261.6, 329.6], [233.1, 293.7, 349.2]];
      const bar = Math.floor(step / 8) % 4;
      const ch = chords[bar];
      const bassSeq = [0, 12, 0, 7, 0, 12, 5, 0];
      const bf = ch[0] / 2 * Math.pow(2, bassSeq[step % 8] / 12);
      this._radioNote(bf, t, .16, 'triangle', .16, 600);
      if (step % 4 === 0) this._radioKick(t, .38);
      if (step % 8 === 4) this._radioHat(t, .09);
      if (step % 2 === 1) this._radioHat(t, .03);
      // "marimba"
      const mel = [0, -1, 7, 4, -1, 5, 7, -1, 9, -1, 7, 4, -1, 2, 0, -1];
      const mi = mel[step % 16];
      if (mi >= 0) this._radioNote(ch[0] * Math.pow(2, mi / 12), t, .28, 'sine', .08);
    }
  }

  stationName() {
    return ['RÁDIO DESLIGADO', 'VERO FM 99.1 — synthwave', 'TROPIBOX 104 — groove'][this.station];
  }
}
