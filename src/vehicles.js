// ============================================================
// BAÍA 84 — vehicles.js
// Modelos procedurais de veículos + física arcade (drift,
// dano, colisões, faróis, buzina) e entrada/saída.
// ============================================================
import * as THREE from 'three';
import { clamp, lerp, angleDiff, dist2D, pick } from './utils.js';

const GLASS = () => new THREE.MeshStandardMaterial({ color: '#1a2430', roughness: .2, metalness: .6 });
const TIRE = () => new THREE.MeshStandardMaterial({ color: '#181818', roughness: .9 });
const CHROME = () => new THREE.MeshStandardMaterial({ color: '#c8ccd4', roughness: .3, metalness: .8 });

export const SPECS = {
  compacto: {
    name: 'COMPACTO', len: 3.2, wid: 1.55, h: 1.25, wheel: .3,
    accel: 9, top: 24, rev: 7, grip: 9, turn: 2.5, r: 1.5,
    colors: ['#e0c040', '#4ac04a', '#4090e0', '#d06060', '#c8c8c8'],
  },
  sedan: {
    name: 'SEDÃ', len: 4.3, wid: 1.8, h: 1.3, wheel: .33,
    accel: 10, top: 28, rev: 8, grip: 8, turn: 2.1, r: 1.8,
    colors: ['#2a4a8a', '#8a2a3a', '#3a5a4a', '#7a7a82', '#a06a30', '#d8d8e0'],
  },
  esportivo: {
    name: 'ESPORTIVO', len: 4.2, wid: 1.9, h: 1.05, wheel: .34,
    accel: 16, top: 37, rev: 9, grip: 6.5, turn: 2.3, r: 1.9, drift: 1.6,
    colors: ['#e0337f', '#ff8c1a', '#18c2b8', '#c0c4cc', '#7a1fe0'],
  },
  taxi: {
    name: 'TÁXI', len: 4.3, wid: 1.8, h: 1.3, wheel: .33,
    accel: 10, top: 27, rev: 8, grip: 8, turn: 2.1, r: 1.8, taxi: true,
    colors: ['#f0c020'],
  },
  van: {
    name: 'VAN', len: 4.9, wid: 2.0, h: 1.9, wheel: .38,
    accel: 7, top: 21, rev: 6, grip: 9.5, turn: 1.7, r: 2.2,
    colors: ['#8a8a92', '#4a6a9a', '#c08040', '#5a9a6a'],
  },
  pickup: {
    name: 'CAMINHONETE', len: 4.8, wid: 1.95, h: 1.5, wheel: .4,
    accel: 9, top: 26, rev: 8, grip: 8.5, turn: 1.9, r: 2.1,
    colors: ['#7a3a2a', '#3a5a7a', '#2a6a4a', '#9a9aa2'],
  },
  viatura: {
    name: 'VIATURA', len: 4.5, wid: 1.85, h: 1.32, wheel: .34,
    accel: 13, top: 32, rev: 9, grip: 8.5, turn: 2.2, r: 1.9, police: true,
    colors: ['#f0f0f0'],
  },
};

// ---------- modelo procedural ----------
function buildCarMesh(spec, color) {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color, roughness: .35, metalness: .55 });
  const { len, wid, h } = spec;
  const wheelR = spec.wheel;
  const baseY = wheelR + 0.1;

  const body = new THREE.Mesh(new THREE.BoxGeometry(wid, h * 0.52, len), bodyMat);
  body.position.y = baseY + h * 0.26;
  body.castShadow = true;
  g.add(body);

  const cabinLen = len * (spec.police || spec.taxi ? 0.5 : 0.46);
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(wid * 0.9, h * 0.42, cabinLen), GLASS());
  cabin.position.set(0, baseY + h * 0.62, len * 0.04);
  cabin.castShadow = true;
  g.add(cabin);

  const roof = new THREE.Mesh(new THREE.BoxGeometry(wid * 0.86, h * 0.1, cabinLen * 0.8), bodyMat);
  roof.position.set(0, baseY + h * 0.86, len * 0.04);
  g.add(roof);

  // para-choques
  for (const s of [-1, 1]) {
    const bumper = new THREE.Mesh(new THREE.BoxGeometry(wid * 0.96, 0.22, 0.28), CHROME());
    bumper.position.set(0, baseY + 0.08, s * len / 2);
    g.add(bumper);
  }
  // faróis (frente = +z, seguindo a convenção de heading)
  const lightGeo = new THREE.BoxGeometry(0.3, 0.14, 0.08);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const isFront = sz > 0;
    const m = new THREE.MeshStandardMaterial({
      color: isFront ? '#fff8e0' : '#a01010',
      emissive: isFront ? '#fff4c0' : '#ff2010',
      emissiveIntensity: 0.15,
    });
    const l = new THREE.Mesh(lightGeo, m);
    l.position.set(sx * wid * 0.36, baseY + h * 0.38, sz * len / 2 + sz * 0.02);
    g.add(l);
    if (isFront) (g.userData.headlights || (g.userData.headlights = [])).push({ mesh: l, mat: m });
    else (g.userData.taillights || (g.userData.taillights = [])).push({ mesh: l, mat: m });
  }
  // rodas
  const wheels = [];
  const wg = new THREE.CylinderGeometry(wheelR, wheelR, 0.24, 10);
  wg.rotateZ(Math.PI / 2);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const w = new THREE.Mesh(wg, TIRE());
    const px = sx * (wid / 2 - 0.08), pz = sz * (len * 0.32);
    w.position.set(px, wheelR, pz);
    g.add(w);
    wheels.push({ mesh: w, front: sz > 0, side: sx });
  }
  // guarnição
  if (spec.taxi) {
    const sign = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.22, 0.3),
      new THREE.MeshStandardMaterial({ color: '#f0c020', emissive: '#f0c020', emissiveIntensity: .4 }));
    sign.position.set(0, baseY + h * 0.95, 0);
    g.add(sign);
  }
  if (spec.police) {
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(wid + 0.02, 0.28, len * 0.7),
      new THREE.MeshStandardMaterial({ color: '#1a4a9a', roughness: .4 }));
    stripe.position.set(0, baseY + h * 0.22, 0);
    g.add(stripe);
    const barBase = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.08, 0.4), CHROME());
    barBase.position.set(0, baseY + h * 0.92, len * 0.04);
    g.add(barBase);
    const redL = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.16, 0.34),
      new THREE.MeshStandardMaterial({ color: '#ff3030', emissive: '#ff2020', emissiveIntensity: 1 }));
    redL.position.set(-0.3, baseY + h * 1.0, len * 0.04);
    g.add(redL);
    const blueL = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.16, 0.34),
      new THREE.MeshStandardMaterial({ color: '#3050ff', emissive: '#2040ff', emissiveIntensity: 1 }));
    blueL.position.set(0.3, baseY + h * 1.0, len * 0.04);
    g.add(blueL);
    g.userData.sirenLights = [redL, blueL];
  }
  g.userData.wheels = wheels;
  return g;
}

// ============================================================
// VEÍCULO (instância física)
// ============================================================
let VID = 0;
export class Vehicle {
  constructor(G, type, color) {
    this.G = G;
    this.id = VID++;
    this.spec = SPECS[type];
    this.type = type;
    this.color = color ?? pick(this.spec.colors);
    this.mesh = buildCarMesh(this.spec, this.color);
    G.scene.add(this.mesh);

    this.pos = new THREE.Vector3();
    this.vel = new THREE.Vector3();
    this.heading = 0;
    this.steer = 0;
    this.hp = 100;
    this.dead = false;       // motor fundido
    this.broken = false;
    this.driver = null;      // 'ai' | 'player' | 'cop' | null
    this.ai = null;          // dados do tráfego
    this.honking = 0;
    this._t = Math.random() * 10;
    this.smokeAcc = 0;
  }

  get speed() { return this.vel.dot(this.forward); }
  get forward() {
    _f.set(Math.sin(this.heading), 0, Math.cos(this.heading));
    return _f;
  }
  get speed01() { return Math.abs(this.speed) / this.spec.top; }
  get kmh() { return Math.abs(this.speed) * 3.6; }

  place(x, z, heading) {
    this.pos.set(x, 0, z);
    this.heading = heading;
    this.vel.set(0, 0, 0);
  }

  damage(v, shake = true) {
    if (this.hp <= 0) return;
    this.hp -= v;
    if (this.hp <= 30) this.broken = true; // fumaça
    if (this.hp <= 0) {
      this.hp = 0;
      this.dead = true; // motor morre
      if (this.driver === 'player') {
        this.G.hud.toast('O motor fundiu! Procure um Pay-n-Spray.', 'bad');
      }
    }
    if (shake && this.driver === 'player') this.G.camCtl.shake(Math.min(v / 30, 1));
  }

  repair() {
    this.hp = 100; this.dead = false; this.broken = false;
  }

  // ---------- física arcade ----------
  updatePhysics(dt, throttle, brake, steerIn, handbrake) {
    const spec = this.spec;
    const f = this.forward;
    const r = _r.set(-f.z, 0, f.x); // direita do motorista
    let vF = this.vel.dot(f);
    let vR = this.vel.dot(r);

    // aceleração / freio / ré
    if (!this.dead) {
      if (throttle > 0) vF += spec.accel * throttle * dt * (1 - Math.abs(vF) / spec.top * 0.5);
      if (brake > 0) {
        if (vF > 0.5) vF -= 18 * brake * dt;       // freio
        else vF = Math.max(vF - spec.accel * 0.6 * brake * dt, -spec.rev); // ré
      }
    }
    // arrasto
    vF *= 1 - 0.55 * dt;
    if (Math.abs(vF) < 0.12 && throttle === 0 && brake === 0) vF = 0;

    // direção (efetiva com velocidade)
    const steerAmt = steerIn * spec.turn;
    const speedFactor = clamp(Math.abs(vF) / 8, 0, 1) * (1 / (1 + Math.abs(vF) * 0.03));
    this.heading += steerAmt * speedFactor * dt * Math.sign(vF || 1);
    this.steer = lerp(this.steer, steerIn, 0.25);

    // aderência lateral (drift com freio de mão)
    const grip = handbrake ? (spec.drift || 2.2) : spec.grip;
    vR *= Math.max(0, 1 - grip * dt);
    // ao esterçar em velocidade, gera força lateral
    vR -= steerAmt * speedFactor * Math.abs(vF) * 0.014;

    // recompõe velocidade
    const f2 = this.forward, r2 = _r.set(-f2.z, 0, f2.x);
    this.vel.copy(f2).multiplyScalar(vF).addScaledVector(r2, vR);

    // integra
    let nx = this.pos.x + this.vel.x * dt;
    let nz = this.pos.z + this.vel.z * dt;

    // ---------- colisões estáticas ----------
    const hit = this.G.city.grid.resolveCircle(nx, nz, spec.r * 0.72);
    if (hit) {
      const impact = Math.abs(this.vel.dot(_n.set(hit.nx, 0, hit.nz)));
      nx += hit.nx * hit.depth;
      nz += hit.nz * hit.depth;
      // reflete
      const vn = this.vel.x * hit.nx + this.vel.z * hit.nz;
      this.vel.x -= 1.55 * vn * hit.nx;
      this.vel.z -= 1.55 * vn * hit.nz;
      this.vel.multiplyScalar(0.62);
      if (impact > 2) {
        this.damage(impact * 1.6);
        this.G.particles.sparks(nx, 0.5, nz, impact);
        if (this.driver === 'player') {
          this.G.audio.crash(impact / 14);
          this.G.camCtl.shake(impact / 16);
          this.G.onPlayerCrash(impact);
        } else if (this.driver) this.G.audio.crash(Math.min(impact / 22, .6));
        this.G.police.reportNoise(impact > 8 ? 0.4 : 0);
      }
    }

    // ---------- colisão veículo x veículo ----------
    for (const o of this.G.vehicles.list) {
      if (o === this || o.sleeping) continue;
      const dx = nx - o.pos.x, dz = nz - o.pos.z;
      const d = Math.hypot(dx, dz);
      const minD = (spec.r + o.spec.r) * 0.78;
      if (d < minD && d > 0.001) {
        const push = (minD - d) / 2;
        const ux = dx / d, uz = dz / d;
        nx += ux * push; nz += uz * push;
        const relV = Math.abs((this.vel.x - o.vel.x) * ux + (this.vel.z - o.vel.z) * uz);
        if (relV > 2.5) {
          this.damage(relV * 0.9); o.damage(relV * 0.9);
          this.G.particles.sparks((this.pos.x + o.pos.x) / 2, 0.5, (this.pos.z + o.pos.z) / 2, relV);
          if (this.driver === 'player' || o.driver === 'player') {
            this.G.audio.crash(relV / 12);
            this.G.police.reportCrime(this.driver === 'player' ? 0.35 : 0);
            this.G.onPlayerCrash(relV);
          }
        }
        this.vel.x += ux * relV * 0.4; this.vel.z += uz * relV * 0.4;
        o.vel.x -= ux * relV * 0.35; o.vel.z -= uz * relV * 0.35;
      }
    }

    this.pos.x = nx; this.pos.z = nz;

    // fumaça se danificado
    if (this.broken && Math.random() < 0.15) {
      this.G.particles.smoke(this.pos.x - f2.x * spec.len * 0.4, 0.8, this.pos.z - f2.z * spec.len * 0.4);
    }

    // ---------- visual ----------
    this._t += dt;
    this.mesh.position.copy(this.pos);
    this.mesh.rotation.y = this.heading;
    // inclinação nas curvas
    const lean = clamp(-vR * 0.012, -0.09, 0.09);
    this.mesh.rotation.z = lerp(this.mesh.rotation.z, lean, 0.2);
    this.mesh.rotation.x = lerp(this.mesh.rotation.x, clamp(-this.speed * 0.0016, -0.05, 0.05), 0.2);

    // rodas
    for (const w of this.mesh.userData.wheels) {
      w.mesh.rotation.x += this.speed * dt / (spec.wheel || 0.33);
      if (w.front) w.mesh.rotation.y = this.steer * 0.5;
    }

    // giroflex
    if (this.spec.police && this.mesh.userData.sirenLights) {
      const on = this.sirenOn;
      const t = this._t * 8;
      this.mesh.userData.sirenLights[0].material.emissiveIntensity = on ? (Math.sin(t) > 0 ? 2.5 : 0.15) : 0.3;
      this.mesh.userData.sirenLights[1].material.emissiveIntensity = on ? (Math.sin(t) > 0 ? 0.15 : 2.5) : 0.3;
    }
    // faróis/lanternas acendem à noite
    const nl = this.G.sky ? this.G.sky.nightFactor : 0;
    if (nl !== this._lastNL) {
      this._lastNL = nl;
      for (const hl of (this.mesh.userData.headlights || [])) hl.mat.emissiveIntensity = 0.15 + nl * 2.4;
      for (const tl of (this.mesh.userData.taillights || [])) tl.mat.emissiveIntensity = 0.15 + nl * 1.5;
    }
  }
}
const _f = new THREE.Vector3(), _r = new THREE.Vector3(), _n = new THREE.Vector3();

// ============================================================
// SISTEMA DE VEÍCULOS (parked cars + do jogador)
// ============================================================
export class Vehicles {
  constructor(G) {
    this.G = G;
    this.list = [];
    this.playerCar = null;
  }

  spawnParked() {
    const G = this.G, city = G.city;
    const types = ['compacto', 'sedan', 'esportivo', 'taxi', 'van', 'pickup'];
    let count = 0;
    for (const spot of city.parkingSpots) {
      if (count >= 42) break;
      if (Math.random() < 0.62) {
        const type = types[Math.floor(Math.random() * types.length)];
        const v = new Vehicle(G, type);
        v.place(spot.x, spot.z, spot.heading);
        v.sleeping = true;
        this.list.push(v);
        count++;
      }
    }
    // carro inicial do jogador na rua em frente à casa segura
    const st = city.locations.safehouse;
    const pv = new Vehicle(G, 'compacto');
    pv.place(st.x + 10, st.z + 3, Math.PI / 2);
    pv.sleeping = true;
    this.list.push(pv);
    // carros na loja (compráveis, na Praça da VERO)
    const dl = city.locations.dealer;
    this.dealerCars = [];
    const offers = [
      { type: 'esportivo', price: 4500 },
      { type: 'pickup', price: 2200 },
      { type: 'van', price: 1800 },
    ];
    offers.forEach((o, i) => {
      const v = new Vehicle(G, o.type);
      v.place(dl.x - 14 + i * 14, dl.z - 6, Math.PI / 2);
      v.sleeping = true;
      v.forSale = o.price;
      this.list.push(v);
      this.dealerCars.push({ veh: v, price: o.price });
    });
  }

  // ---------- entrada / saída ----------
  nearestEnterable(player) {
    let best = null, bd = 3.6;
    for (const v of this.list) {
      const d = dist2D(player.pos.x, player.pos.z, v.pos.x, v.pos.z);
      if (d < bd && !v.dead) { bd = d; best = v; }
    }
    return best;
  }

  tryEnter(player) {
    const v = this.nearestEnterable(player);
    if (!v) return false;
    const wasAI = v.driver === 'ai';
    v.driver = 'player';
    v.sleeping = false;
    v.sirenOn = false;
    player.inVehicle = v;
    player.mesh.visible = false;
    this.playerCar = v;
    this.G.camCtl.mode = 'car';
    this.G.audio.engineStart();
    this.G.hud.showVehicleUI(true, v.spec.name);
    if (v.forSale) {
      this.G.hud.hint(`Este carro está à venda: $ ${v.forSale} — dirija até a <b>LOJA</b> para comprar`);
    }
    if (wasAI) {
      // roubo de veículo ocupado!
      this.G.police.reportCrime(1.2);
      this.G.hud.toast('Você roubou um carro! A polícia foi avisada.', 'bad');
      this.G.peds.panicAt(v.pos.x, v.pos.z, 12);
    } else if (v.type === 'viatura') {
      this.G.police.reportCrime(0.8);
    }
    return true;
  }

  exit(player) {
    const v = player.inVehicle;
    if (!v) return;
    // só sai com o carro devagar
    if (v.speed > 5) { this.G.hud.toast('Reduza antes de sair do carro.', 'bad'); return; }
    v.driver = null;
    v.sleeping = true;
    // posição de saída: lado esquerdo
    const f = v.forward;
    const ex = v.pos.x - f.z * 2.2, ez = v.pos.z + f.x * 2.2;
    player.pos.set(ex, 0, ez);
    const hit = this.G.city.grid.resolveCircle(ex, ez, 0.42);
    if (hit) { player.pos.x = v.pos.x - f.z * -2.2; player.pos.z = v.pos.z + f.x * -2.2; }
    player.inVehicle = null;
    player.mesh.visible = true;
    this.G.camCtl.mode = 'foot';
    this.G.audio.engineStop();
    this.G.audio.horn(false);
    this.G.audio.setStation(0);
    this.G.hud.showVehicleUI(false);
  }

  // ---------- compra na loja ----------
  buyPlayerCar(veh) {
    const G = this.G;
    if (G.player.money < veh.price) {
      G.hud.toast('Dinheiro insuficiente!', 'bad');
      G.audio.fail();
      return false;
    }
    G.player.money -= veh.price;
    G.hud.toast(`Você comprou um ${veh.veh.spec.name}! Ele é seu para sempre.`, 'good');
    G.audio.cash();
    veh.veh.forSale = null;
    veh.price = 0;
    G.save.save();
    return true;
  }

  update(dt) {
    // nada por aqui: física do carro do jogador roda em main (drivePlayer),
    // tráfego e polícia atualizam os seus.
    this._cleanTimer = (this._cleanTimer || 0) - dt;
    if (this._cleanTimer <= 0) {
      this._cleanTimer = 5;
      // remove carros abandonados muito longe
      const pp = this.G.player.pos;
      for (let i = this.list.length - 1; i >= 0; i--) {
        const v = this.list[i];
        if (v !== this.playerCar && !v.driver && !v.forSale &&
            dist2D(v.pos.x, v.pos.z, pp.x, pp.z) > 520 && v.type !== 'viatura') {
          v.mesh.removeFromParent();
          this.list.splice(i, 1);
        }
      }
    }
  }

  spawnTrafficCar(x, z, heading) {
    const types = ['compacto', 'sedan', 'taxi', 'van', 'pickup'];
    const v = new Vehicle(this.G, types[Math.floor(Math.random() * types.length)]);
    v.place(x, z, heading);
    v.driver = 'ai';
    this.list.push(v);
    return v;
  }

  spawnSpecific(type, x, z, heading) {
    const v = new Vehicle(this.G, type);
    v.place(x, z, heading);
    v.sleeping = true;
    this.list.push(v);
    return v;
  }

  spawnPolice(x, z, heading) {
    const v = new Vehicle(this.G, 'viatura');
    v.place(x, z, heading);
    v.driver = 'cop';
    v.sirenOn = true;
    this.list.push(v);
    return v;
  }

  remove(v) {
    v.mesh.removeFromParent();
    const i = this.list.indexOf(v);
    if (i >= 0) this.list.splice(i, 1);
    if (this.playerCar === v) this.playerCar = null;
  }
}
