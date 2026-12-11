// ============================================================
// BAÍA 84 — player.js
// Rig humanoide procedural (reutilizado por NPCs), animação
// procedural, controlador em 3ª pessoa, câmera orbital e melee.
// ============================================================
import * as THREE from 'three';
import { clamp, lerp, angleLerp, dist2D } from './utils.js';

const SKIN = ['#c98d5f', '#8a5a3a', '#e8b88a', '#6b4226', '#d9a06b'];
const SHIRT = ['#e0337f', '#3fa06a', '#4a6ee0', '#c9a02f', '#8a4ae0', '#e0652f', '#2fb8c9', '#b84a4a'];
const PANTS = ['#2a3a5e', '#3d3d46', '#4a3a2a', '#264a3a', '#4a2a2a'];

// ---------- Rig humanoide ----------
export function makeHuman(opts = {}) {
  const skin = opts.skin ?? SKIN[Math.floor(Math.random() * SKIN.length)];
  const shirt = opts.shirt ?? SHIRT[Math.floor(Math.random() * SHIRT.length)];
  const pants = opts.pants ?? PANTS[Math.floor(Math.random() * PANTS.length)];
  const scale = opts.scale ?? 1;

  const mat = c => new THREE.MeshStandardMaterial({ color: c, roughness: .85 });
  const g = new THREE.Group();

  const box = (w, h, d, m, y = 0) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
    mesh.position.y = y;
    mesh.castShadow = true;
    return mesh;
  };

  // pernas (pivot no quadril)
  const makeLeg = side => {
    const leg = new THREE.Group();
    leg.position.set(side * 0.11, 0.86, 0);
    const upper = box(0.17, 0.44, 0.2, mat(pants), -0.22);
    const knee = new THREE.Group();
    knee.position.y = -0.44;
    const lower = box(0.15, 0.42, 0.18, mat(pants), -0.21);
    const shoe = box(0.16, 0.09, 0.28, mat('#222'), -0.05);
    shoe.position.z = 0.04;
    knee.add(lower, shoe);
    leg.add(upper, knee);
    return { root: leg, knee };
  };
  const legL = makeLeg(-1), legR = makeLeg(1);

  // corpo
  const torso = new THREE.Group();
  torso.position.y = 0.86;
  const chest = box(0.42, 0.52, 0.24, mat(shirt), 0.26);
  const belly = box(0.34, 0.14, 0.2, mat(shirt), -0.02);
  torso.add(chest, belly);

  // cabeça
  const headG = new THREE.Group();
  headG.position.y = 0.52;
  const head = box(0.26, 0.28, 0.26, mat(skin), 0.14);
  const hair = box(0.28, 0.12, 0.28, mat(opts.hair ?? '#2a2018'), 0.29);
  headG.add(head, hair);
  torso.add(headG);

  // braços (pivot no ombro)
  const makeArm = side => {
    const arm = new THREE.Group();
    arm.position.set(side * 0.27, 0.44, 0);
    const upper = box(0.13, 0.34, 0.15, mat(shirt), -0.17);
    const elbow = new THREE.Group();
    elbow.position.y = -0.34;
    const lower = box(0.11, 0.3, 0.12, mat(skin), -0.15);
    arm.add(upper, elbow);
    elbow.add(lower);
    return { root: arm, elbow };
  };
  const armL = makeArm(-1), armR = makeArm(1);
  torso.add(armL.root, armR.root);

  g.add(legL.root, legR.root, torso);
  g.scale.setScalar(scale);
  return {
    group: g, torso, headG, legL, legR, armL, armR,
    phase: 0, // fase de caminhada
  };
}

// ---------- Animação procedural ----------
export function animateHuman(h, anim, dt, speed01) {
  h.phase += dt * (anim === 'run' ? 11 : anim === 'walk' ? 6.5 : 2);
  const s = Math.sin(h.phase), c = Math.cos(h.phase);
  const amp = anim === 'run' ? 1 : anim === 'walk' ? 0.55 : 0.06;

  h.legL.root.rotation.x = s * 0.8 * amp;
  h.legR.root.rotation.x = -s * 0.8 * amp;
  h.legL.knee.rotation.x = Math.max(0, -Math.sin(h.phase + 0.6)) * 0.9 * amp;
  h.legR.knee.rotation.x = Math.max(0, -Math.sin(h.phase + 0.6 + Math.PI)) * 0.9 * amp;
  h.armL.root.rotation.x = -s * 0.75 * amp;
  h.armR.root.rotation.x = s * 0.75 * amp;
  h.armL.elbow.rotation.x = -0.35 - Math.max(0, s) * 0.5 * amp;
  h.armR.elbow.rotation.x = -0.35 - Math.max(0, -s) * 0.5 * amp;
  h.torso.rotation.x = anim === 'run' ? 0.18 : anim === 'walk' ? 0.05 : 0.02 + Math.sin(h.phase * 0.5) * 0.015;
  h.torso.position.y = 0.86 + Math.abs(c) * 0.04 * amp;
  h.headG.rotation.x = -h.torso.rotation.x * 0.8;

  if (anim === 'punch') {
    h.armR.root.rotation.x = -1.9;
    h.armR.elbow.rotation.x = -0.15;
    h.torso.rotation.y = -0.4;
  } else h.torso.rotation.y = 0;

  if (anim === 'jump') {
    h.legL.root.rotation.x = 0.5; h.legR.root.rotation.x = -0.3;
    h.armL.root.rotation.x = -2.6; h.armR.root.rotation.x = -2.6;
  }
  if (anim === 'fall') { // derrubado
    h.group.rotation.x = -Math.PI / 2 + 0.15;
  } else {
    h.group.rotation.x = 0;
  }
}

// ============================================================
// CÂMERA DE 3ª PESSOA (a pé e veículo)
// ============================================================
export class ChaseCam {
  constructor(camera) {
    this.cam = camera;
    this.yaw = Math.PI; this.pitch = 0.32;
    this.dist = 6.2; this.targetDist = 6.2;
    this.mode = 'foot'; // foot | car
    this._shake = 0;
  }
  update(dt, targetPos, targetYaw, speed01, input, settings) {
    const sens = 0.0022 * (settings.sens / 5);
    this.yaw -= input.mouse.dx * sens;
    this.pitch += (settings.invertY ? 1 : -1) * input.mouse.dy * sens;
    this.pitch = clamp(this.pitch, -0.3, 1.15);
    this.targetDist = clamp(this.targetDist + input.mouse.wheel * 0.7, 3.2, 11);

    if (this.mode === 'car') {
      // acompanha levemente a direção do carro
      const wanted = targetYaw + Math.PI + (speed01 > 0.02 ? 0 : 0);
      this.yaw = angleLerp(this.yaw, angleLerpClose(wanted), 0.03);
      this.dist = lerp(this.dist, 7.5 + speed01 * 2.5, 0.08);
    } else {
      this.dist = lerp(this.dist, this.targetDist, 0.18);
    }

    const h = Math.sin(this.pitch) * this.dist;
    const flat = Math.cos(this.pitch) * this.dist;
    const cx = targetPos.x + Math.sin(this.yaw) * flat;
    const cz = targetPos.z + Math.cos(this.yaw) * flat;
    const cy = targetPos.y + 1.6 + h;

    // tremor (colisões)
    this._shake = Math.max(0, this._shake - dt * 2.5);
    const sh = this._shake;
    const jx = (Math.random() - .5) * sh * 0.5, jy = (Math.random() - .5) * sh * 0.4;

    this.cam.position.set(cx + jx, Math.max(cy, 0.6), cz + jy);
    this.cam.lookAt(targetPos.x + jx * .4, targetPos.y + (this.mode === 'car' ? 1.4 : 1.5), targetPos.z + jy * .4);
  }
  shake(v) { this._shake = Math.min(1.4, this._shake + v); }
}
function angleLerpClose(a) { return a; }

// ============================================================
// JOGADOR
// ============================================================
export class Player {
  constructor(G) {
    this.G = G;
    this.human = makeHuman({
      skin: '#c98d5f', shirt: '#ffd36e', pants: '#2a3a5e', hair: '#1a140e',
    });
    this.mesh = this.human.group;
    // headphones (marca do herói: DJ de rádio pirata)
    const hp = new THREE.Mesh(
      new THREE.TorusGeometry(0.16, 0.035, 6, 12, Math.PI),
      new THREE.MeshStandardMaterial({ color: '#e0337f', roughness: .5 }));
    hp.position.set(0, 0.16, 0);
    hp.rotation.y = Math.PI / 2;
    this.human.headG.add(hp);

    G.scene.add(this.mesh);

    this.pos = new THREE.Vector3(0, 0, 0);
    this.vel = new THREE.Vector3();
    this.heading = 0;
    this.onGround = true;
    this.health = 100;
    this.maxHealth = 100;
    this.money = 250;
    this.inVehicle = null;
    this.anim = 'idle';
    this.punchT = 0;
    this.dmgCooldown = 0;
    this.regenT = 0;
    this.dead = false;
    this.knockT = 0;
    this.stepAcc = 0;
  }

  spawn(x, z) {
    this.pos.set(x, 0, z);
    this.vel.set(0, 0, 0);
    this.health = this.maxHealth;
    this.dead = false;
    this.mesh.visible = true;
    this.mesh.rotation.z = 0;
  }

  damage(v, silent) {
    if (this.dead || this.G.godmode) return;
    this.health -= v;
    this.dmgCooldown = 0.4;
    this.regenT = 7;
    this.G.hud.hitFlash();
    if (!silent) this.G.audio.crash(Math.min(v / 25, 1.2));
    if (this.health <= 0) {
      this.health = 0;
      this.dead = true;
      this.G.onPlayerDeath();
    }
  }

  update(dt) {
    const G = this.G, input = G.input;

    if (this.inVehicle) {
      this.mesh.visible = false;
      this.pos.copy(this.inVehicle.pos);
      return;
    }
    this.mesh.visible = !this.dead;

    // ---------- regeneração lenta ----------
    this.regenT = Math.max(0, this.regenT - dt);
    if (this.regenT === 0 && !this.dead) this.health = Math.min(this.maxHealth, this.health + dt * 4);

    if (this.dead) return;

    // ---------- derrubado ----------
    if (this.knockT > 0) {
      this.knockT -= dt;
      this.anim = 'fall';
      animateHuman(this.human, 'fall', dt, 0);
      this.mesh.position.copy(this.pos);
      return;
    }

    // ---------- input de movimento ----------
    let ix = 0, iz = 0;
    if (input.down('fwd')) iz -= 1;
    if (input.down('back')) iz += 1;
    if (input.down('left')) ix -= 1;
    if (input.down('right')) ix += 1;
    const moving = ix !== 0 || iz !== 0;
    const sprinting = input.down('sprint') && moving;
    const camYaw = G.camCtl.yaw;

    // direção relativa à câmera
    const dirX = (Math.sin(camYaw) * -iz + Math.cos(camYaw) * ix * -1);
    const dirZ = (Math.cos(camYaw) * -iz - Math.sin(camYaw) * ix * -1);

    if (moving) {
      const len = Math.hypot(dirX, dirZ) || 1;
      const nx = dirX / len, nz = dirZ / len;
      const target = sprinting ? 6.6 : 2.6;
      this.vel.x = lerp(this.vel.x, nx * target, 1 - Math.pow(0.0001, dt));
      this.vel.z = lerp(this.vel.z, nz * target, 1 - Math.pow(0.0001, dt));
      this.heading = angleLerp(this.heading, Math.atan2(nx, nz), 1 - Math.pow(0.0001, dt));
    } else {
      this.vel.x = lerp(this.vel.x, 0, 1 - Math.pow(0.001, dt));
      this.vel.z = lerp(this.vel.z, 0, 1 - Math.pow(0.001, dt));
    }

    // ---------- pulo / gravidade ----------
    if (input.down('jump') && this.onGround) {
      this.vel.y = 5.4;
      this.onGround = false;
      G.audio.footstep(true);
    }
    this.vel.y -= 15 * dt;
    this.pos.y += this.vel.y * dt;
    if (this.pos.y <= 0) {
      if (!this.onGround && this.vel.y < -9) G.audio.footstep(true);
      this.pos.y = 0; this.vel.y = 0; this.onGround = true;
    }

    // ---------- colisão ----------
    let nx = this.pos.x + this.vel.x * dt;
    let nz = this.pos.z + this.vel.z * dt;
    const hit = G.city.grid.resolveCircle(nx, nz, 0.42);
    if (hit) {
      nx += hit.nx * hit.depth;
      nz += hit.nz * hit.depth;
      this.vel.x *= 0.2; this.vel.z *= 0.2;
    }
    this.pos.x = nx; this.pos.z = nz;

    // ---------- soco ----------
    this.punchT = Math.max(0, this.punchT - dt);
    if (input.hit('punch') && this.punchT === 0) {
      this.punchT = 0.42;
      G.audio.punch();
      this.tryPunch();
    }

    // ---------- animação ----------
    const spd = Math.hypot(this.vel.x, this.vel.z);
    let anim = 'idle';
    if (!this.onGround) anim = 'jump';
    else if (this.punchT > 0.14) anim = 'punch';
    else if (spd > 4) anim = 'run';
    else if (spd > 0.4) anim = 'walk';
    this.anim = anim;
    animateHuman(this.human, anim, dt, spd / 6.6);

    // passos sonoros
    if ((anim === 'walk' || anim === 'run')) {
      this.stepAcc += dt * (anim === 'run' ? 11 : 6.5);
      if (this.stepAcc > Math.PI) {
        this.stepAcc -= Math.PI;
        G.audio.footstep(anim === 'run');
      }
    }

    this.mesh.position.copy(this.pos);
    this.mesh.rotation.y = this.heading;
  }

  tryPunch() {
    const G = this.G;
    const px = this.pos.x + Math.sin(this.heading) * 1.1;
    const pz = this.pos.z + Math.cos(this.heading) * 1.1;
    // acerta pedestres
    for (const p of G.peds.list) {
      if (p.state === 'down') continue;
      if (dist2D(px, pz, p.pos.x, p.pos.z) < 1.4) {
        G.peds.knock(p, this.heading, true);
        G.police.reportCrime(0.5);
        return;
      }
    }
    // acenta carros
    for (const v of G.vehicles.list) {
      if (v === this.inVehicle) continue;
      if (dist2D(px, pz, v.pos.x, v.pos.z) < v.spec.r + 0.5) {
        v.damage(4, false);
        G.audio.crash(0.4);
        return;
      }
    }
  }
}
