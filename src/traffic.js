// ============================================================
// BAÍA 84 — traffic.js
// Tráfego autônomo: faixas (mão direita), semáforos,
  // desvio de obstáculos, buzina e gerenciamento de densidade.
// ============================================================
import { R, NB, P, ROAD_W } from './city.js';
import { clamp, angleDiff, dist2D, rand, randInt } from './utils.js';

const LANE = 3.6;          // deslocamento da faixa (mão direita)
const APPROACH = 10;       // onde para na linha do semáforo
const right = (dx, dz) => ({ x: -dz, z: dx });

export class Traffic {
  constructor(G) {
    this.G = G;
    this.cars = [];
    this.targetCount = 24;
  }

  nodeX(i) { return R(i); }
  nodeZ(j) { return R(j); }

  // ponto de entrada do cruzamento (i,j) vindo na direção d
  entryPoint(i, j, d) {
    const rx = right(d.x, d.z);
    return { x: this.nodeX(i) - d.x * APPROACH + rx.x * LANE, z: this.nodeZ(j) - d.z * APPROACH + rx.z * LANE };
  }
  // ponto de saída do cruzamento (i,j) indo na direção d
  exitPoint(i, j, d) {
    const rx = right(d.x, d.z);
    return { x: this.nodeX(i) + d.x * APPROACH + rx.x * LANE, z: this.nodeZ(j) + d.z * APPROACH + rx.z * LANE };
  }

  lanePos(i, j, d, t) { // ponto na faixa indo do nó (i,j) na direção d, t metros além
    const rx = right(d.x, d.z);
    return { x: this.nodeX(i) + d.x * t + rx.x * LANE, z: this.nodeZ(j) + d.z * t + rx.z * LANE };
  }

  pickDirection(i, j, d) {
    const opts = [];
    const dirs = [{ x: d.x, z: d.z }, { x: -d.z, z: d.x }, { x: d.z, z: -d.x }]; // reto, dir?, esq? (ajusta abaixo)
    // reto
    if (this.inGrid(i + d.x, j + d.z)) opts.push({ d: dirs[0], w: 0.56 });
    // direita = right(d)
    const rd = right(d.x, d.z);
    if (this.inGrid(i + rd.x, j + rd.z)) opts.push({ d: { x: rd.x, z: rd.z }, w: 0.22 });
    // esquerda = -right(d)
    if (this.inGrid(i - rd.x, j - rd.z)) opts.push({ d: { x: -rd.x, z: -rd.z }, w: 0.22 });
    if (!opts.length) opts.push({ d: { x: -d.x, z: -d.z }, w: 1 }); // retorno
    let r = Math.random();
    for (const o of opts) { r -= o.w; if (r <= 0) return o.d; }
    return opts[opts.length - 1].d;
  }
  inGrid(i, j) { return i >= 0 && i <= NB && j >= 0 && j <= NB; }

  // ---------- gerência do pool ----------
  manage() {
    const pp = this.G.player.pos;
    // despawn distante
    for (let k = this.cars.length - 1; k >= 0; k--) {
      const c = this.cars[k];
      const d = dist2D(c.pos.x, c.pos.z, pp.x, pp.z);
      if (d > 430 || c.dead) {
        this.G.vehicles.remove(c);
        this.cars.splice(k, 1);
      }
    }
    // spawn
    let tries = 0;
    while (this.cars.length < this.targetCount && tries < 12) {
      tries++;
      const i = randInt(0, NB), j = randInt(0, NB);
      const dirs = [{ x: 1, z: 0 }, { x: -1, z: 0 }, { x: 0, z: 1 }, { x: 0, z: -1 }];
      const d = dirs[randInt(0, 3)];
      if (!this.inGrid(i + d.x, j + d.z)) continue;
      const t = rand(30, P - 30);
      const lp = this.lanePos(i, j, d, t);
      const dist = dist2D(lp.x, lp.z, pp.x, pp.z);
      if (dist < 120 || dist > 330) continue;
      // não spawnar em cima de outro carro
      let blocked = false;
      for (const c of this.cars) if (dist2D(c.pos.x, c.pos.z, lp.x, lp.z) < 14) { blocked = true; break; }
      if (blocked) continue;
      const v = this.G.vehicles.spawnTrafficCar(lp.x, lp.z, Math.atan2(d.x, d.z));
      v.ai = {
        ni: i + d.x, nj: j + d.z,   // nó que está se aproximando
        d,
        stage: 'seg',
        cruise: rand(9.5, 13),
        stuckT: 0,
      };
      v.ai.wp = this.entryPoint(v.ai.ni, v.ai.nj, d);
      v.vel.set(d.x, 0, d.z).multiplyScalar(9);
      this.cars.push(v);
    }
  }

  // ---------- IA de condução ----------
  driveAI(v, dt) {
    const ai = v.ai;
    if (!ai) return;
    const pp = v.pos;

    // chegou ao waypoint?
    const dwp = dist2D(pp.x, pp.z, ai.wp.x, ai.wp.z);
    if (dwp < 3.5) this.nextWaypoint(v);

    // alvo atual
    let tgt = ai.wp;
    let brake = 0, throttle = 0;

    // semáforo: se aproximando da entrada em stage 'seg'
    if (ai.stage === 'seg') {
      const axis = ai.d.x !== 0 ? 'ew' : 'ns';
      const st = this.G.city.lightState(ai.ni, ai.nj, axis);
      const stopDist = dwp - 1.2;
      if ((st === 'red' || st === 'yellow') && stopDist < 26 && stopDist > -1) {
        if (stopDist < 12) brake = 1; else throttle = 0.35;
        // parado na linha
        if (stopDist < 0.5) { brake = 1; throttle = 0; }
      } else {
        throttle = 0.75;
      }
    } else {
      throttle = 0.8; // cruzando
    }

    // obstáculo à frente?
    const f = v.forward;
    for (const o of this.G.vehicles.list) {
      if (o === v) continue;
      const rx = o.pos.x - pp.x, rz = o.pos.z - pp.z;
      const fd = rx * f.x + rz * f.z;
      if (fd < 1 || fd > 15) continue;
      const lt = Math.abs(rx * f.z - rz * f.x);
      if (lt < 2.4) {
        if (fd < 5 + (o.speed || 0) * 0.6) { brake = 1; throttle = 0; }
        else if (fd < 9) throttle = 0.15;
      }
    }
    // pedestres na frente
    for (const p of this.G.peds.list) {
      const rx = p.pos.x - pp.x, rz = p.pos.z - pp.z;
      const fd = rx * f.x + rz * f.z;
      if (fd < 1 || fd > 10) continue;
      const lt = Math.abs(rx * f.z - rz * f.x);
      if (lt < 1.6) { brake = 1; throttle = 0; }
    }

    // travado?
    if (brake > 0 && Math.abs(v.speed) < 0.5) ai.stuckT += dt; else ai.stuckT = 0;
    if (ai.stuckT > 3 && ai.stuckT < 3.1 && dist2D(pp.x, pp.z, this.G.player.pos.x, this.G.player.pos.z) < 50) {
      this.G.audio.blip(330, .25, 'square', .1); // buzina de trás
    }
    if (ai.stuckT > 12) { v.ai = null; this.G.vehicles.remove(v); const idx = this.cars.indexOf(v); if (idx >= 0) this.cars.splice(idx, 1); return; }

    // fora da pista (empurrado)? re-spawna se longe do jogador
    if (dist2D(pp.x, pp.z, this.G.player.pos.x, this.G.player.pos.z) > 240) {
      v.ai = null; this.G.vehicles.remove(v);
      const idx = this.cars.indexOf(v); if (idx >= 0) this.cars.splice(idx, 1);
      return;
    }

    // direção
    const want = Math.atan2(tgt.x - pp.x, tgt.z - pp.z);
    const err = angleDiff(v.heading, want);
    const steer = clamp(err * 1.6, -1, 1);

    // executa
    v.updatePhysics(dt, throttle, brake, steer, false);
  }

  nextWaypoint(v) {
    const ai = v.ai;
    if (ai.stage === 'seg') {
      // chegou na entrada do cruzamento → cruza
      const nd = this.pickDirection(ai.ni, ai.nj, ai.d);
      ai.d2 = nd;
      ai.wp = this.exitPoint(ai.ni, ai.nj, nd);
      ai.stage = 'cross';
    } else {
      // cruzou → novo segmento
      ai.d = ai.d2;
      ai.ni += ai.d.x; ai.nj += ai.d.z;
      if (!this.inGrid(ai.ni, ai.nj)) { ai.ni -= ai.d.x; ai.nj -= ai.d.z; ai.d = { x: -ai.d.x, z: -ai.d.z }; }
      ai.wp = this.entryPoint(ai.ni, ai.nj, ai.d);
      ai.stage = 'seg';
    }
  }

  update(dt) {
    this._mg = (this._mg || 0) - dt;
    if (this._mg <= 0) { this._mg = 1.2; this.manage(); }
    for (const c of this.cars) this.driveAI(c, dt);
  }

  clearAll() {
    for (const c of [...this.cars]) {
      const i = this.cars.indexOf(c);
      this.G.vehicles.remove(c);
      this.cars.splice(i, 1);
    }
  }
}
