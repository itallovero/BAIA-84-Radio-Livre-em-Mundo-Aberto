// ============================================================
// BAÍA 84 — particles.js
// Sistema de partículas com shader de pontos (faíscas, fumaça).
// ============================================================
import * as THREE from 'three';

export class Particles {
  constructor(scene, cap = 260) {
    this.cap = cap;
    this.positions = new Float32Array(cap * 3);
    this.data = new Float32Array(cap * 4);  // rgb + alpha (vida)
    this.geo = new THREE.BufferGeometry();
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));
    this.geo.setAttribute('aData', new THREE.BufferAttribute(this.data, 4));
    this.mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      uniforms: {},
      vertexShader: `
        attribute vec4 aData;
        varying vec4 vData;
        void main() {
          vData = aData;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          float sz = mix(6.0, 1.2, aData.w) * 46.0;
          gl_PointSize = sz * (30.0 / max(1.0, -mv.z));
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `
        varying vec4 vData;
        void main() {
          float d = length(gl_PointCoord - 0.5);
          if (d > 0.5) discard;
          gl_FragColor = vec4(vData.rgb, vData.w * (1.0 - d * 1.6));
        }`,
    });
    this.points = new THREE.Points(this.geo, this.mat);
    this.points.frustumCulled = false;
    scene.add(this.points);
    this.alive = [];
    for (let i = 0; i < cap; i++) { this.alive.push(false); this.positions[i * 3 + 1] = -999; }
    this.cursor = 0;
    this.geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 4000);
  }

  spawn(x, y, z, vx, vy, vz, r, g, b, life) {
    const i = this.cursor;
    this.cursor = (this.cursor + 1) % this.cap;
    this.alive[i] = true;
    this.life = this.life || new Float32Array(this.cap);
    this.maxLife = this.maxLife || new Float32Array(this.cap);
    this.vel = this.vel || [];
    if (!this.vel[i]) this.vel[i] = { x: 0, y: 0, z: 0 };
    this.positions[i * 3] = x; this.positions[i * 3 + 1] = y; this.positions[i * 3 + 2] = z;
    this.vel[i].x = vx; this.vel[i].y = vy; this.vel[i].z = vz;
    this.life[i] = life; this.maxLife[i] = life;
    const d = this.data;
    d[i * 4] = r; d[i * 4 + 1] = g; d[i * 4 + 2] = b; d[i * 4 + 3] = 1;
  }

  sparks(x, y, z, strength = 1) {
    const n = Math.min(4 + Math.floor(strength), 14);
    for (let k = 0; k < n; k++) {
      this.spawn(x, y, z,
        (Math.random() - .5) * 6, Math.random() * 5, (Math.random() - .5) * 6,
        1.0, 0.75, 0.25, 0.35 + Math.random() * 0.3);
    }
  }

  smoke(x, y, z) {
    this.spawn(x + (Math.random() - .5), y, z + (Math.random() - .5),
      (Math.random() - .5) * .5, 1.4 + Math.random(), (Math.random() - .5) * .5,
      0.32, 0.32, 0.35, 1.1 + Math.random() * .5);
  }

  update(dt) {
    const pos = this.positions, d = this.data;
    let any = false;
    for (let i = 0; i < this.cap; i++) {
      if (!this.alive[i]) continue;
      any = true;
      this.life[i] -= dt;
      if (this.life[i] <= 0) { this.alive[i] = false; d[i * 4 + 3] = 0; pos[i * 3 + 1] = -999; continue; }
      const v = this.vel[i];
      pos[i * 3] += v.x * dt; pos[i * 3 + 1] += v.y * dt; pos[i * 3 + 2] += v.z * dt;
      v.y -= 2.2 * dt;
      if (v.y < -3) v.y = -3;
      d[i * 4 + 3] = this.life[i] / this.maxLife[i];
    }
    if (any) {
      this.geo.attributes.position.needsUpdate = true;
      this.geo.attributes.aData.needsUpdate = true;
    }
  }
}
