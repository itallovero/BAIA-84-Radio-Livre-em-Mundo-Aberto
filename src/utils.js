// ============================================================
// BAÍA 84 — utils.js
// Matemática, RNG determinístico, grade espacial de colisão
// ============================================================

export const clamp = (v, a, b) => v < a ? a : (v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = t => t * t * (3 - 2 * t);

export function angleLerp(a, b, t) {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return a + d * t;
}

export function angleDiff(a, b) {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

export const dist2D = (x1, z1, x2, z2) => Math.hypot(x2 - x1, z2 - z1);

// ---- RNG determinístico (mulberry32) ----
export function makeRng(seed) {
  let s = seed >>> 0;
  const rng = () => {
    s |= 0; s = (s + 0x6D2B79F5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  rng.range = (a, b) => a + rng() * (b - a);
  rng.int = (a, b) => Math.floor(a + rng() * (b - a + 1));
  rng.pick = arr => arr[Math.floor(rng() * arr.length)];
  rng.chance = p => rng() < p;
  return rng;
}

export const rand = (a = 1, b) => b === undefined ? Math.random() * a : a + Math.random() * (b - a);
export const randInt = (a, b) => Math.floor(rand(a, b + 1));
export const pick = arr => arr[Math.floor(Math.random() * arr.length)];

// ---- Formatação ----
export function fmtMoney(v) {
  return '$ ' + Math.max(0, Math.floor(v)).toLocaleString('pt-BR');
}
export function fmtTime(s) {
  s = Math.max(0, Math.ceil(s));
  return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
}

// ============================================================
// Grade espacial de AABBs estáticos (prédios, postes, props)
// Query rápida por área para colisão e IA.
// ============================================================
export class StaticGrid {
  constructor(cellSize = 24) {
    this.cs = cellSize;
    this.cells = new Map();
    this.boxes = [];
  }
  _key(ix, iz) { return ix * 100000 + iz; }

  addBox(x, z, hx, hz, tag = 0, height = 10) {
    const b = { x, z, hx, hz, tag, height, id: this.boxes.length };
    this.boxes.push(b);
    const cs = this.cs;
    const x0 = Math.floor((x - hx) / cs), x1 = Math.floor((x + hx) / cs);
    const z0 = Math.floor((z - hz) / cs), z1 = Math.floor((z + hz) / cs);
    for (let ix = x0; ix <= x1; ix++)
      for (let iz = z0; iz <= z1; iz++) {
        const k = this._key(ix, iz);
        let arr = this.cells.get(k);
        if (!arr) { arr = []; this.cells.set(k, arr); }
        arr.push(b);
      }
    return b;
  }

  // Retorna AABBs que sobrepõem o círculo (x,z,r)
  queryCircle(x, z, r, out = []) {
    out.length = 0;
    const cs = this.cs;
    const x0 = Math.floor((x - r) / cs), x1 = Math.floor((x + r) / cs);
    const z0 = Math.floor((z - r) / cs), z1 = Math.floor((z + r) / cs);
    for (let ix = x0; ix <= x1; ix++)
      for (let iz = z0; iz <= z1; iz++) {
        const arr = this.cells.get(this._key(ix, iz));
        if (!arr) continue;
        for (const b of arr) if (!b.__q && out.indexOf(b) === -1) { b.__q = 1; out.push(b); }
      }
    for (const b of out) b.__q = 0;
    return out;
  }

  // Colisão círculo x AABB — retorna menor vetor de correção (push out)
  resolveCircle(px, pz, r, maxH = Infinity, boxes = null) {
    const list = boxes || this.queryCircle(px, pz, r + 1);
    let hit = null;
    for (const b of list) {
      if (b.height < maxH) continue;
      const dx = px - b.x, dz = pz - b.z;
      const cx = clamp(dx, -b.hx, b.hx), cz = clamp(dz, -b.hz, b.hz);
      const ox = dx - cx, oz = dz - cz;
      const d2 = ox * ox + oz * oz;
      if (d2 < r * r) {
        let nx, nz, depth;
        if (d2 > 1e-6) {
          const d = Math.sqrt(d2);
          nx = ox / d; nz = oz / d; depth = r - d;
        } else {
          // centro dentro do box — empurra pelo eixo mais raso
          const px2 = b.hx - Math.abs(dx), pz2 = b.hz - Math.abs(dz);
          if (px2 < pz2) { nx = Math.sign(dx) || 1; nz = 0; depth = px2 + r; }
          else { nx = 0; nz = Math.sign(dz) || 1; depth = pz2 + r; }
        }
        if (!hit || depth > hit.depth) hit = { nx, nz, depth, box: b };
      }
    }
    return hit;
  }
}

// ---- Pool simples de objetos ----
export class Pool {
  constructor(create) { this.create = create; this.free = []; }
  get() { return this.free.pop() || this.create(); }
  release(o) { this.free.push(o); }
}
