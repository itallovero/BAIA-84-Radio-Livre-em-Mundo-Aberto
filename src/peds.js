// ============================================================
// BAÍA 84 — peds.js
// Pedestres: anéis de calçada por quadra, travessias, fuga,
  // atropelamentos, reação ao jogador e à polícia.
// ============================================================
import * as THREE from 'three';
import { makeHuman, animateHuman } from './player.js';
import { R, NB, P } from './city.js';
import { clamp, dist2D, randInt, rand, pick } from './utils.js';

let PID = 0;

export class Peds {
  constructor(G) {
    this.G = G;
    this.list = [];
    this.target = 34;
  }

  ringOf(bi, bj) {
    const x0 = R(bi) + 9.5, z0 = R(bj) + 9.5;
    return [
      { x: x0, z: z0 }, { x: x0 + 53, z: z0 },
      { x: x0 + 53, z: z0 + 53 }, { x: x0, z: z0 + 53 },
    ];
  }

  spawnOne() {
    const pp = this.G.player.pos;
    const bi = clamp(Math.floor(pp.x / P) + randInt(-2, 2), 0, NB - 1);
    const bj = clamp(Math.floor(pp.z / P) + randInt(-2, 2), 0, NB - 1);
    const ring = this.ringOf(bi, bj);
    const k = randInt(0, 3);
    const at = ring[k];
    if (dist2D(at.x, at.z, pp.x, pp.z) < 30 || dist2D(at.x, at.z, pp.x, pp.z) > 240) return false;

    const h = makeHuman();
    const p = {
      id: PID++, human: h, mesh: h.group,
      pos: new THREE.Vector3(at.x + rand(-1, 1), 0, at.z + rand(-1, 1)),
      heading: rand(0, Math.PI * 2),
      state: 'walk',
      bi, bj, corner: k, dirn: Math.random() < .5 ? 1 : -1,
      speed: rand(1.1, 1.7),
      stateT: 0,
      health: 45,
      fleeDir: null,
      phase: rand(0, 10),
    };
    this.G.scene.add(p.mesh);
    this.list.push(p);
    return true;
  }

  removePed(p) {
    this.G.scene.remove(p.mesh);
    p.mesh.traverse(o => { if (o.geometry) o.geometry.dispose?.(); });
    const i = this.list.indexOf(p);
    if (i >= 0) this.list.splice(i, 1);
  }

  manage() {
    const pp = this.G.player.pos;
    for (let k = this.list.length - 1; k >= 0; k--) {
      const p = this.list[k];
      if (dist2D(p.pos.x, p.pos.z, pp.x, pp.z) > 270 || p.health <= 0 && p.stateT > 12) this.removePed(p);
    }
    let tries = 0;
    while (this.list.length < this.target && tries < 10) { tries++; this.spawnOne(); }
  }

  panicAt(x, z, radius) {
    for (const p of this.list) {
      if (p.state === 'down' || p.state === 'flee') continue;
      if (dist2D(p.pos.x, p.pos.z, x, z) < radius) {
        p.state = 'flee';
        p.stateT = rand(3, 6);
        const a = Math.atan2(p.pos.x - x, p.pos.z - z);
        p.fleeDir = a;
      }
    }
  }

  knock(p, fromHeading, by) {
    p.state = 'down';
    p.stateT = rand(3.5, 6);
    p.health -= 30;
    p.downDir = fromHeading;
    if (by) {
      // voa um pouco na direção do golpe
      p.pos.x += Math.sin(fromHeading) * 1.2;
      p.pos.z += Math.cos(fromHeading) * 1.2;
    }
  }

  // ---------- FSM ----------
  updatePed(p, dt) {
    p.stateT -= dt;
    const pp = p.pos;

    switch (p.state) {
      case 'walk': {
        // alvo: próximo canto do anel
        const ring = this.ringOf(p.bi, p.bj);
        const tgt = ring[(p.corner + p.dirn + 4) % 4];
        const d = dist2D(pp.x, pp.z, tgt.x, tgt.z);
        if (d < 1.2) {
          p.corner = (p.corner + p.dirn + 4) % 4;
          // decide próximo passo
          const r = Math.random();
          if (r < 0.08) p.state = 'idle', p.stateT = rand(1.5, 4);
          else if (r < 0.13) this.tryCross(p);
          else if (r < 0.2) p.dirn = -p.dirn;
        } else {
          const a = Math.atan2(tgt.x - pp.x, tgt.z - pp.z);
          p.heading = a;
          pp.x += Math.sin(a) * p.speed * dt;
          pp.z += Math.cos(a) * p.speed * dt;
        }
        break;
      }
      case 'idle': {
        if (p.stateT <= 0) { p.state = 'walk'; }
        p.heading += Math.sin(p.phase + performance.now() * 0.0004) * dt * 0.4;
        break;
      }
      case 'cross': {
        const d = dist2D(pp.x, pp.z, p.crossTo.x, p.crossTo.z);
        if (d < 1.4) {
          p.bi = p.crossBi; p.bj = p.crossBj;
          p.corner = p.crossCorner;
          p.state = 'walk';
        } else {
          const a = Math.atan2(p.crossTo.x - pp.x, p.crossTo.z - pp.z);
          p.heading = a;
          pp.x += Math.sin(a) * p.speed * 1.5 * dt;
          pp.z += Math.cos(a) * p.speed * 1.5 * dt;
        }
        break;
      }
      case 'flee': {
        if (p.stateT <= 0) { p.state = 'walk'; break; }
        const a = p.fleeDir + Math.sin(p.phase * 3 + performance.now() * 0.001) * 0.5;
        p.heading = a;
        pp.x += Math.sin(a) * 4.5 * dt;
        pp.z += Math.cos(a) * 4.5 * dt;
        // colisão leve com prédios
        const hit = this.G.city.grid.resolveCircle(pp.x, pp.z, 0.4);
        if (hit) { pp.x += hit.nx * hit.depth; pp.z += hit.nz * hit.depth; p.fleeDir += 0.8; }
        break;
      }
      case 'down': {
        if (p.stateT <= 0) {
          p.state = 'flee'; p.stateT = rand(3, 5);
          p.fleeDir = rand(0, Math.PI * 2);
        }
        break;
      }
    }

    // ---------- carros e jogador ----------
    if (p.state !== 'down') {
      for (const v of this.G.vehicles.list) {
        const sp = Math.abs(v.speed);
        if (sp < 4) continue;
        const d = dist2D(pp.x, pp.z, v.pos.x, v.pos.z);
        if (d < v.spec.r + 0.6) {
          // atropelado!
          const dir = v.speed > 0 ? v.heading : v.heading + Math.PI;
          this.knock(p, dir, true);
          p.health -= sp * 2.2;
          v.damage(2);
          this.G.audio.punch();
          this.G.particles.sparks(pp.x, 0.8, pp.z, sp);
          if (v.driver === 'player') {
            this.G.police.reportCrime(1);
            this.G.hud.toast('Você atropelou um pedestre!', 'bad');
          }
          if (p.health <= 0) { /* fica caído até despawn */ }
        } else if (d < 7 && sp > 12 && Math.random() < dt * 6 && p.state === 'walk') {
          p.state = 'flee'; p.stateT = rand(1.5, 3);
          p.fleeDir = Math.atan2(pp.x - v.pos.x, pp.z - v.pos.z);
        }
      }
      // jogador correndo pra cima
      const pd = dist2D(pp.x, pp.z, this.G.player.pos.x, this.G.player.pos.z);
      if (pd < 2 && this.G.player.anim === 'run' && Math.random() < dt * 4 && p.state === 'walk') {
        p.state = 'flee'; p.stateT = rand(1, 2.5);
        p.fleeDir = Math.atan2(pp.x - this.G.player.pos.x, pp.z - this.G.player.pos.z);
      }
    }

    // ---------- visual ----------
    const cam = this.G.player.pos;
    const dc = dist2D(pp.x, pp.z, cam.x, cam.z);
    p.mesh.visible = dc < 240;
    if (dc < 170 && p.mesh.visible) {
      animateHuman(p.human,
        p.state === 'flee' ? 'run' :
        p.state === 'down' ? 'fall' :
        p.state === 'idle' ? 'idle' : 'walk', dt, 0);
    }
    p.mesh.position.copy(pp);
    if (p.state === 'down') {
      p.mesh.rotation.y = p.downDir ?? p.heading;
    } else {
      p.mesh.rotation.y = p.heading;
    }
  }

  tryCross(p) {
    // canto 0=NO 1=NE 2=SE 3=SO
    const opts = [];
    const { bi, bj, corner } = p;
    if (corner === 0) { if (bj > 0) opts.push({ dbi: 0, dbj: -1, nc: 3 }); if (bi > 0) opts.push({ dbi: -1, dbj: 0, nc: 1 }); }
    if (corner === 1) { if (bj > 0) opts.push({ dbi: 0, dbj: -1, nc: 2 }); if (bi < NB - 1) opts.push({ dbi: 1, dbj: 0, nc: 0 }); }
    if (corner === 2) { if (bj < NB - 1) opts.push({ dbi: 0, dbj: 1, nc: 1 }); if (bi < NB - 1) opts.push({ dbi: 1, dbj: 0, nc: 3 }); }
    if (corner === 3) { if (bj < NB - 1) opts.push({ dbi: 0, dbj: 1, nc: 0 }); if (bi > 0) opts.push({ dbi: -1, dbj: 0, nc: 2 }); }
    if (!opts.length) return;
    const o = opts[Math.floor(Math.random() * opts.length)];
    const nr = this.ringOf(bi + o.dbi, bj + o.dbj);
    p.crossTo = nr[o.nc];
    p.crossBi = bi + o.dbi; p.crossBj = bj + o.dbj;
    p.crossCorner = o.nc;
    p.state = 'cross';
  }

  update(dt) {
    this._mg = (this._mg || 0) - dt;
    if (this._mg <= 0) { this._mg = 1.4; this.manage(); }
    for (const p of this.list) this.updatePed(p, dt);
  }

  clearAll() {
    for (const p of [...this.list]) this.removePed(p);
  }
}
