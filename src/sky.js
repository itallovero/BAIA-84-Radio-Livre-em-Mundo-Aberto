// ============================================================
// BAÍA 84 — sky.js
// Ciclo de dia e noite: céu em gradiente (shader), sol/lua,
// estrelas, fog e iluminação dinâmica.
// ============================================================
import * as THREE from 'three';
import { clamp } from './utils.js';

const DAY_TOP = new THREE.Color('#63bdf2'), DAY_HOR = new THREE.Color('#d8ecf8');
const DUSK_TOP = new THREE.Color('#3d2a6e'), DUSK_HOR = new THREE.Color('#ff9d5c');
const NIGHT_TOP = new THREE.Color('#0a0e2a'), NIGHT_HOR = new THREE.Color('#243a66');

export class Sky {
  constructor(scene) {
    this.scene = scene;
    this.time = 9.5 * 60; // minutos do dia (começa de manhã)
    this.dayLengthMin = 12; // 12 minutos reais = 24h do jogo
    this.nightFactor = 0;

    // --- domo do céu (raio 1000: sempre dentro do far plane) ---
    const skyGeo = new THREE.SphereGeometry(1000, 24, 12);
    this.uniforms = {
      topColor: { value: DAY_TOP.clone() },
      horColor: { value: DAY_HOR.clone() },
      sunDir: { value: new THREE.Vector3(0, 1, 0) },
      sunColor: { value: new THREE.Color('#fff2c9') },
      glow: { value: 0.4 },
    };
    const skyMat = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      side: THREE.BackSide, depthWrite: false, fog: false,
      vertexShader: `
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: `
        uniform vec3 topColor, horColor, sunColor;
        uniform vec3 sunDir;
        uniform float glow;
        varying vec3 vDir;
        void main() {
          float h = clamp(vDir.y, 0.0, 1.0);
          vec3 col = mix(horColor, topColor, pow(h, 0.62));
          float s = max(dot(normalize(vDir), normalize(sunDir)), 0.0);
          col += sunColor * pow(s, 30.0) * 1.4 * glow;          // disco solar suave
          col += sunColor * pow(s, 3.5) * 0.22 * glow;          // halo
          gl_FragColor = vec4(col, 1.0);
        }`,
    });
    this.dome = new THREE.Mesh(skyGeo, skyMat);
    this.dome.renderOrder = -10;
    this.dome.frustumCulled = false;
    scene.add(this.dome);

    // --- estrelas ---
    const starCount = 420;
    const pos = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      const a = Math.random() * Math.PI * 2, e = Math.random() * Math.PI * 0.48;
      const r = 880;
      pos[i * 3] = Math.cos(a) * Math.cos(e) * r;
      pos[i * 3 + 1] = Math.sin(e) * r + 60;
      pos[i * 3 + 2] = Math.sin(a) * Math.cos(e) * r;
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.starMat = new THREE.PointsMaterial({ color: 0xcfe0ff, size: 2.4, sizeAttenuation: false, transparent: true, opacity: 0, fog: false, depthWrite: false });
    this.stars = new THREE.Points(starGeo, this.starMat);
    this.stars.frustumCulled = false;
    this.stars.renderOrder = -9;
    scene.add(this.stars);

    // --- sol e lua (billboards simples) ---
    this.sunMesh = new THREE.Mesh(
      new THREE.CircleGeometry(34, 20),
      new THREE.MeshBasicMaterial({ color: 0xfff3c4, fog: false, transparent: true, opacity: .95 })
    );
    this.moonMesh = new THREE.Mesh(
      new THREE.CircleGeometry(24, 20),
      new THREE.MeshBasicMaterial({ color: 0xdfe8ff, fog: false, transparent: true, opacity: .95 })
    );
    scene.add(this.sunMesh, this.moonMesh);

    // cache de cores
    this._c1 = new THREE.Color(); this._c2 = new THREE.Color();
  }

  // horas decimais: 0..24
  get hours() { return (this.time / 60) % 24; }

  update(dt, sunLight, hemi, sceneFog, camPos) {
    this.time += dt * (24 * 60 / this.dayLengthMin) / 60; // minutos do jogo
    const h = this.hours;

    // elevação solar: 6h nasce, 18h se põe (seno)
    const sunAngle = ((h - 6) / 12) * Math.PI; // 0..PI durante o dia
    const elev = Math.sin(sunAngle);
    const sunDist = 900;
    const sx = Math.cos(sunAngle) * sunDist, sy = elev * sunDist, sz = sunDist * 0.38;

    sunLight.position.set(sx, Math.max(sy, -300), sz);
    sunLight.target.position.set(0, 0, 0);

    // fator noite 0 (dia pleno) → 1 (noite fechada)
    const nf = this.nightFactor = clamp(1 - (elev + 0.14) * 2.6, 0, 1);

    // paleta do céu: dia → pôr do sol → noite
    const duskAmt = clamp(1 - Math.abs(elev) * 3.2, 0, 1);
    const top = this._c1.copy(DAY_TOP).lerp(DUSK_TOP, duskAmt).lerp(NIGHT_TOP, nf);
    const hor = this._c2.copy(DAY_HOR).lerp(DUSK_HOR, duskAmt).lerp(NIGHT_HOR, nf);
    this.uniforms.topColor.value.copy(top);
    this.uniforms.horColor.value.copy(hor);
    this.uniforms.sunDir.value.set(sx, sy, sz).normalize();
    this.uniforms.glow.value = clamp(1 - nf * 1.4, 0, 1);

    // luz solar
    sunLight.intensity = clamp(elev * 1.9 + 0.15, 0.04, 2.1) * (1 - nf * 0.92);
    sunLight.color.setHSL(0.11, 0.5 * (1 - elev * 0.5) + 0.2, 0.82 - 0.22 * nf);

    // ambiente hemisférico
    hemi.intensity = lerpN(0.9, 0.5, nf) + duskAmt * 0.14;
    hemi.color.copy(hor); hemi.groundColor.set(nf > 0.5 ? '#141420' : '#4a4438');

    // fog
    sceneFog.color.copy(hor).multiplyScalar(lerpN(1.0, 0.55, nf));

    // estrelas / sol / lua
    this.starMat.opacity = nf * 0.95;
    this.sunMesh.position.set(sx * 1.05, sy * 1.05, sz * 1.05);
    this.sunMesh.lookAt(camPos);
    this.sunMesh.visible = sy > -60;
    this.sunMesh.renderOrder = -8;
    const mx = -sx, my = -sy, mz = -sz;
    this.moonMesh.position.set(mx * 1.05, my * 1.05, mz * 1.05);
    this.moonMesh.lookAt(camPos);
    this.moonMesh.visible = my > -60;
    this.moonMesh.renderOrder = -8;
    this.dome.position.copy(camPos);
    this.stars.position.copy(camPos);
  }

  formatClock() {
    const h = Math.floor(this.hours), m = Math.floor((this.hours % 1) * 60);
    return String(h).padStart(2, '0') + ':' + String(m).padStart(2, '0');
  }
}

function lerpN(a, b, t) { return a + (b - a) * t; }
