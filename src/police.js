// ============================================================
// BAÍA 84 — police.js
// Níveis de procurado (0–5 estrelas), viaturas com IA de
// perseguição, prisão (busted), evasão e Pay-n-Spray.
// ============================================================
import * as THREE from 'three';
import { clamp, dist2D, angleDiff, rand } from './utils.js';
import { R, NB, P } from './city.js';

export class Police {
  constructor(G) {
    this.G = G;
    this.wantedF = 0;   // valor contínuo 0..5.4
    this.cops = [];
    this.bustT = 0;
    this.evadeT = 0;
    this.sirenAudio = false;
  }

  get wanted() { return Math.min(5, Math.floor(this.wantedF)); }

  reportCrime(sev) {
    if (this.wantedF < 0.3 && sev < 0.4) return; // delitos pequenos passam
    const before = this.wanted;
    this.wantedF = Math.min(5.4, this.wantedF + sev * 0.8);
    if (this.wanted > before) {
      this.G.audio.star();
      this.G.hud.updateStars();
    }
    this.evadeT = 0;
  }

  reportNoise(sev) {
    if (this.wantedF > 0.4) this.wantedF = Math.min(5.4, this.wantedF + sev * 0.08);
  }

  clearWanted() {
    this.wantedF = 0;
    this.hadStars = false;
    this.G.hud.updateStars();
    this.despawnAll();
  }

  spawnCop() {
    const G = this.G, pp = G.player.pos;
    // spawn numa rua a 120–220m do jogador
    for (let t = 0; t < 14; t++) {
      const i = clamp(Math.round(pp.x / P) + Math.round(rand(-3, 3)), 0, NB);
      const j = clamp(Math.round(pp.z / P) + Math.round(rand(-3, 3)), 0, NB);
      const x = R(i), z = R(j);
      const d = dist2D(x, z, pp.x, pp.z);
      if (d < 100 || d > 240) continue;
      const v = G.vehicles.spawnPolice(x, z, Math.atan2(pp.x - x, pp.z - z));
      v.ai = { stuckT: 0, revT: 0 };
      this.cops.push(v);
      return v;
    }
    return null;
  }

  despawnAll() {
    for (const c of [...this.cops]) this.removeCop(c, false);
  }

  removeCop(v, crash) {
    this.G.vehicles.remove(v);
    const i = this.cops.indexOf(v);
    if (i >= 0) this.cops.splice(i, 1);
  }

  // ---------- IA da viatura ----------
  driveCop(v, dt) {
    const G = this.G;
    const target = G.player.pos;
    const tv = G.player.inVehicle;
    // antecipa posição do alvo
    const lead = tv ? 0.6 : 0;
    const tx = target.x + (tv ? tv.vel.x * lead : 0);
    const tz = target.z + (tv ? tv.vel.z * lead : 0);

    const d = dist2D(v.pos.x, v.pos.z, tx, tz);
    const want = Math.atan2(tx - v.pos.x, tz - v.pos.z);
    const err = angleDiff(v.heading, want);

    let throttle = 1, brake = 0, steer = clamp(err * 1.8, -1, 1);

    // chegou perto: alinhar e frear
    if (d < 14) {
      if (Math.abs(err) > 1.4) { throttle = 0.25; }
      else if (!tv) { throttle = 0.12; if (d < 8 && v.speed > 3) brake = 0.7; }
    }
    // manobra de desencalhe
    if (Math.abs(v.speed) < 0.6) { v.ai.stuckT += dt; } else v.ai.stuckT = 0;
    if (v.ai.stuckT > 2.2) { v.ai.revT = 1.4; v.ai.stuckT = 0; }
    if (v.ai.revT > 0) {
      v.ai.revT -= dt;
      throttle = 0; brake = 1; steer = -steer;
    }

    v.updatePhysics(dt, throttle, brake, steer, false);

    // dano do jogador ao bater em viatura
    if (d < v.spec.r + 12 && tv && Math.abs(tv.speed - v.speed) > 8) {
      // contabilizado via colisão física
    }
  }

  update(dt) {
    const G = this.G;
    const pp = G.player.pos;

    // ---------- manter número de viaturas ----------
    const wantCops = this.wanted === 0 ? 0 : Math.min(this.wanted + 1, 6);
    if (this.wanted > 0 && this.cops.length < wantCops) {
      this._sp = (this._sp || 0) - dt;
      if (this._sp <= 0) { this._sp = 2.2; this.spawnCop(); }
    }
    if (this.wanted === 0 && this.cops.length) this.despawnAll();

    // ---------- dirigir ----------
    for (const c of this.cops) this.driveCop(c, dt);

    // ---------- contatos: prisão ----------
    let closeCop = null;
    for (const c of this.cops) {
      const d = dist2D(c.pos.x, c.pos.z, pp.x, pp.z);
      if (d < 9 && Math.abs(c.speed) < 3.5) closeCop = c;
    }
    if (closeCop && this.wanted > 0 && G.player.knockT <= 0) {
      const pinned = !G.player.inVehicle || Math.abs(G.player.inVehicle.speed) < 2.5;
      if (pinned) {
        this.bustT += dt;
        G.hud.hint('<b>DETIDO EM 3s…</b> FUJA!');
        if (this.bustT > 3) { this.bustT = 0; G.onPlayerBusted(); return; }
      } else this.bustT = Math.max(0, this.bustT - dt * 2);
    } else this.bustT = Math.max(0, this.bustT - dt * 2);

    // ---------- evasão ----------
    if (this.wanted > 0) {
      let nearest = 1e9;
      for (const c of this.cops) nearest = Math.min(nearest, dist2D(c.pos.x, c.pos.z, pp.x, pp.z));
      const need = 110 + this.wanted * 22;
      if (nearest > need) {
        this.evadeT += dt;
        const needT = 5 + this.wanted * 3;
        if (this.evadeT > needT) {
          this.wantedF = Math.max(0, this.wantedF - dt * 0.55);
          if (Math.floor(this.wantedF) < this.wanted) {
            G.hud.updateStars();
            if (this.wantedF <= 0.4) {
              this.wantedF = 0;
              G.hud.toast('Você despistou a polícia. Ufa!', 'good');
            }
          }
        }
      } else this.evadeT = Math.max(0, this.evadeT - dt * 2);
    }

    // ---------- sirene (áudio se perto) ----------
    let anyNear = false;
    for (const c of this.cops)
      if (dist2D(c.pos.x, c.pos.z, pp.x, pp.z) < 75) anyNear = true;
    if (anyNear !== this.sirenAudio) {
      this.sirenAudio = anyNear;
      G.audio.siren(anyNear);
    }
  }
}
