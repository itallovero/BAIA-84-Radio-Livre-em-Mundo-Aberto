// ============================================================
// BAÍA 84 — city.js
// Geração procedural da cidade: malha viária, distritos,
// prédios (geometria mesclada), calçadas, praia, docas, parque,
// postes, árvores, semáforos (pool instanciado) e colisões.
// ============================================================
import * as THREE from 'three';
import { mergeGeometries } from '../vendor/BufferGeometryUtils.js';
import * as TX from './textures.js';
import { StaticGrid, clamp, makeRng } from './utils.js';

export const P = 72;          // pitch: bloco + rua
export const ROAD_W = 16;     // largura da faixa de asfalto
export const NB = 14;         // blocos por lado (ruas 0..14)
export const T = NB * P + ROAD_W; // extensão total = 1024
export const R = i => i * P + ROAD_W / 2; // centro da rua i

const SIDE = 3;               // calçada

export const DISTRICTS = {
  CENTRO: 'CENTRO', DOCA: 'DOCA NORTE', INDUSTRIA: 'ZONA INDUSTRIAL',
  JARDINS: 'JARDINS DO LESTE', PRAIA: 'PRAIA DO FAROL', PARQUE: 'PARQUE DAS MARÉS',
  COMERCIO: 'COMÉRCIO', RESIDENCIAL: 'VILA NOVA',
};

export class City {
  constructor(scene, seed = 84) {
    this.scene = scene;
    this.rng = makeRng(seed);
    this.grid = new StaticGrid(24);
    this.lights = { intersections: [], pool: [], freeSlots: [] };
    this.parkingSpots = [];
    this.emissiveMats = [];   // materiais que acendem à noite
    this.locations = {};
    this.districtMap = [];
    this.lampPositions = [];
    this._waterT = 0;
    this._pedRings = [];
  }

  districtOf(bi, bj) {
    if (bi >= 5 && bi <= 8 && bj >= 5 && bj <= 8) return DISTRICTS.CENTRO;
    if (bj <= 1) return DISTRICTS.DOCA;
    if (bi <= 2 && bj >= 2) return DISTRICTS.INDUSTRIA;
    if (bi >= 10 && bj >= 5 && bj <= 10) return DISTRICTS.JARDINS;
    if (bj >= 12 && bi >= 3 && bi <= 10) return DISTRICTS.PRAIA;
    if (bi >= 3 && bi <= 4 && bj >= 4 && bj <= 5) return DISTRICTS.PARQUE;
    if ((bi >= 9 && bj <= 4) || (bi >= 3 && bi <= 9 && bj >= 9 && bj <= 11 && !(bj >= 12))) return DISTRICTS.COMERCIO;
    if (bi >= 9 && bj >= 5) return DISTRICTS.RESIDENCIAL;
    return DISTRICTS.COMERCIO;
  }

  placeName(x, z) {
    if (x < 0 || x > T || z < 0 || z > T) {
      if (z > T + 20) return 'MAR DE CRISTAL';
      if (z < -20) return 'MAR DE CRISTAL';
      return 'RODOVIA 84';
    }
    const bi = clamp(Math.floor((x - ROAD_W / 2) / P), 0, NB - 1);
    const bj = clamp(Math.floor((z - ROAD_W / 2) / P), 0, NB - 1);
    return this.districtMap[bj * NB + bi] || DISTRICTS.COMERCIO;
  }

  // ------------------------------------------------------------
  async build(onProgress = () => {}) {
    const rng = this.rng;
    const step = async (i, msg) => { onProgress(i, msg); await this._tick(); };
    const tick = this._tick.bind(this);

    for (let bj = 0; bj < NB; bj++)
      for (let bi = 0; bi < NB; bi++)
        this.districtMap[bj * NB + bi] = this.districtOf(bi, bj);
    await tick();

    // ===== 1. CHÃO BASE: asfalto sob tudo =====
    await step(8, 'Asfaltando…');
    const asphalt = TX.asphaltTexture();
    asphalt.repeat.set(300, 300);
    const groundGeo = new THREE.PlaneGeometry(T + 1200, T + 1200);
    groundGeo.rotateX(-Math.PI / 2);
    const ground = new THREE.Mesh(groundGeo, new THREE.MeshStandardMaterial({ map: asphalt, roughness: .95 }));
    ground.position.set(T / 2, 0, T / 2);
    ground.receiveShadow = true;
    this.scene.add(ground);
    this.ground = ground;

    // ===== 2. MAR E AREIA =====
    await step(16, 'Enchendo o mar…');
    this._buildNature();

    // ===== 3. MARCAÇÕES VIÁRIAS =====
    await step(24, 'Pintando o asfalto…');
    this._buildRoadMarkings();

    // ===== 4. CALÇADAS =====
    await step(32, 'Levantando calçadas…');
    this._buildSidewalks();

    // ===== 5. PRÉDIOS =====
    await step(44, 'Construindo a cidade…');
    this._buildBlocks();

    // ===== 6. PROPS (postes, árvores, hidrantes…) =====
    await step(64, 'Plantando árvores, postes ecia…');
    this._buildProps();

    // ===== 7. SEMÁFOROS =====
    await step(74, 'Instalando semáforos…');
    this._buildTrafficLights();

    // ===== 8. PONTOS DE INTERESSE =====
    await step(84, 'Erguendo o farol…');
    this._buildLandmarks();

    // ===== 9. MAPA 2D (minimapa) =====
    await step(92, 'Desenhando o mapa…');
    this._buildMapImage();
    await step(100, 'Pronto!');
  }

  _tick() { return new Promise(r => setTimeout(r, 0)); }

  // ============================================================
  // MAR / PRAIA / DOCA / MATA
  // ============================================================
  _buildNature() {
    const waterTex = TX.waterTexture();
    waterTex.repeat.set(60, 60);
    this.waterMat = new THREE.MeshStandardMaterial({
      map: waterTex, transparent: true, opacity: .88, roughness: .25, metalness: .1, color: '#9ec8ff',
    });
    const wMat = this.waterMat;

    // mar ao sul
    const seaS = new THREE.Mesh(new THREE.PlaneGeometry(2600, 1400), wMat);
    seaS.rotation.x = -Math.PI / 2;
    seaS.position.set(T / 2, -0.4, T + 60 + 700);
    this.scene.add(seaS);
    // mar ao norte
    const seaN = new THREE.Mesh(new THREE.PlaneGeometry(2600, 1400), wMat);
    seaN.rotation.x = -Math.PI / 2;
    seaN.position.set(T / 2, -0.4, -60 - 700);
    this.scene.add(seaN);

    // praia de areia
    const sandTex = TX.sandTexture();
    const sand = new THREE.Mesh(new THREE.PlaneGeometry(T + 16, 78),
      new THREE.MeshStandardMaterial({ map: sandTex, roughness: 1 }));
    sandTex.repeat.set(60, 10);
    sand.rotation.x = -Math.PI / 2;
    sand.position.set(T / 2, 0.03, T + 8 + 38);
    sand.receiveShadow = true;
    this.scene.add(sand);

    // píer de madeira
    const pierMat = new THREE.MeshStandardMaterial({ color: '#8a6a45', roughness: .9 });
    const pier = new THREE.Mesh(new THREE.BoxGeometry(8, 0.6, 90), pierMat);
    pier.position.set(T * 0.72, 0.5, T + 8 + 45);
    pier.castShadow = true; pier.receiveShadow = true;
    this.scene.add(pier);
    // corrimãos
    for (const s of [-1, 1]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.9, 88), pierMat);
      rail.position.set(T * 0.72 + s * 3.7, 1.4, T + 8 + 45);
      this.scene.add(rail);
    }
    // paredes do píer (evitar cair)
    this.grid.addBox(T * 0.72 - 4.4, T + 8 + 45, 0.4, 45, 0, 4);
    this.grid.addBox(T * 0.72 + 4.4, T + 8 + 45, 0.4, 45, 0, 4);

    // doca norte: concreto
    const dockTex = TX.asphaltTexture(); dockTex.repeat.set(40, 4);
    const dock = new THREE.Mesh(new THREE.PlaneGeometry(T + 16, 44),
      new THREE.MeshStandardMaterial({ map: dockTex, roughness: .9, color: '#9aa2ac' }));
    dock.rotation.x = -Math.PI / 2;
    dock.position.set(T / 2, 0.05, -8 - 22);
    dock.receiveShadow = true;
    this.scene.add(dock);

    // faixas de mata leste/oeste
    const grassTex = TX.grassTexture();
    grassTex.repeat.set(80, 80);
    for (const side of [-1, 1]) {
      const wild = new THREE.Mesh(new THREE.PlaneGeometry(420, T + 800),
        new THREE.MeshStandardMaterial({ map: grassTex, roughness: 1 }));
      wild.rotation.x = -Math.PI / 2;
      wild.position.set(side < 0 ? -212 : T + 212, 0.02, T / 2);
      wild.receiveShadow = true;
      this.scene.add(wild);
    }

    // limites de mundo (paredes invisíveis)
    const WALL = 200;
    this.grid.addBox(-WALL / 2 - 6, T / 2, WALL / 2, T / 2 + 500, 0, 50);   // oeste
    this.grid.addBox(T + WALL / 2 + 6, T / 2, WALL / 2, T / 2 + 500, 0, 50); // leste
    this.grid.addBox(T / 2, -66, T / 2 + 400, 1.5, 0, 40);                   // mar norte
    this.grid.addBox(T / 2, T + 66 + 24, T / 2 + 400, 1.5, 0, 40);           // mar sul (além da praia)

    this.locations.beach = { x: T / 2, z: T + 40 };
    this.locations.pier = { x: T * 0.72, z: T + 90 };
  }

  // ============================================================
  // FAIXAS DE RUA + FAIXA DE PEDESTRE
  // ============================================================
  _buildRoadMarkings() {
    const geos = [];
    const addStripe = (x, z, w, l) => {
      const g = new THREE.PlaneGeometry(w, l);
      g.rotateX(-Math.PI / 2);
      g.translate(x, 0.045, z);
      geos.push(g);
    };
    // linha central tracejada
    for (let i = 0; i <= NB; i++) {
      for (let s = 0; s < NB * P; s += 8) {
        addStripe(R(i), s + 4, 0.35, 4);            // ruas verticais
        addStripe(s + 4, R(i), 4, 0.35);            // ruas horizontais
      }
    }
    // faixas de pedestre nas interseções (4 lados)
    for (let i = 0; i <= NB; i++)
      for (let j = 0; j <= NB; j++) {
        const cx = R(i), cz = R(j);
        for (let k = -1; k <= 1; k += 2) {
          for (let st = -2; st <= 2; st++) {
            addStripe(cx + st * 1.4, cz + k * 5.6, 0.7, 2.6); // travessia vertical
            addStripe(cx + k * 5.6, cz + st * 1.4, 2.6, 0.7); // travessia horizontal
          }
        }
      }
    const merged = mergeGeometries(geos, false);
    const mesh = new THREE.Mesh(merged, new THREE.MeshStandardMaterial({
      color: '#e8e8e0', roughness: .8, emissive: '#777766', emissiveIntensity: .12,
    }));
    mesh.receiveShadow = true;
    this.scene.add(mesh);
  }

  // ============================================================
  // CALÇADAS (lajes de 56x56 por bloco) + lotes internos
  // ============================================================
  _buildSidewalks() {
    const walkGeos = [], grassGeos = [], concGeos = [];
    for (let bj = 0; bj < NB; bj++)
      for (let bi = 0; bi < NB; bi++) {
        const x0 = R(bi) + ROAD_W / 2, z0 = R(bj) + ROAD_W / 2; // canto do bloco
        const cx = x0 + 28, cz = z0 + 28;
        const g = new THREE.PlaneGeometry(56, 56);
        g.rotateX(-Math.PI / 2);
        const uv = g.attributes.uv;
        for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 28, uv.getY(i) * 28);
        g.translate(cx, 0.06, cz);
        walkGeos.push(g);

        const d = this.districtMap[bj * NB + bi];
        if (d === DISTRICTS.PARQUE || d === DISTRICTS.JARDINS) {
          const gg = new THREE.PlaneGeometry(50, 50);
          gg.rotateX(-Math.PI / 2);
          const guv = gg.attributes.uv;
          for (let i = 0; i < guv.count; i++) guv.setXY(i, guv.getX(i) * 12, guv.getY(i) * 12);
          gg.translate(cx, 0.09, cz);
          grassGeos.push(gg);
        } else if (d === DISTRICTS.DOCA || d === DISTRICTS.INDUSTRIA) {
          const cg = new THREE.PlaneGeometry(50, 50);
          cg.rotateX(-Math.PI / 2);
          const cuv = cg.attributes.uv;
          for (let i = 0; i < cuv.count; i++) cuv.setXY(i, cuv.getX(i) * 20, cuv.getY(i) * 20);
          cg.translate(cx, 0.09, cz);
          concGeos.push(cg);
        }

        // grade de pedestres: anel na calçada (inset 1.5m)
        this._pedRings.push([
          [x0 + 1.5, z0 + 1.5], [x0 + 54.5, z0 + 1.5],
          [x0 + 54.5, z0 + 54.5], [x0 + 1.5, z0 + 54.5],
        ]);
      }

    const walkMat = new THREE.MeshStandardMaterial({ map: TX.sidewalkTexture(), roughness: .95 });
    const walkMesh = new THREE.Mesh(mergeGeometries(walkGeos, false), walkMat);
    walkMesh.receiveShadow = true;
    this.scene.add(walkMesh);

    if (grassGeos.length) {
      const gm = new THREE.Mesh(mergeGeometries(grassGeos, false),
        new THREE.MeshStandardMaterial({ map: TX.grassTexture(), roughness: 1 }));
      gm.receiveShadow = true;
      this.scene.add(gm);
    }
    if (concGeos.length) {
      const cm = new THREE.Mesh(mergeGeometries(concGeos, false),
        new THREE.MeshStandardMaterial({ map: TX.sidewalkTexture(), color: '#8c8f99', roughness: .95 }));
      cm.receiveShadow = true;
      this.scene.add(cm);
    }
  }

  // ============================================================
  // PRÉDIOS POR DISTRITO (geometria mesclada por material)
  // ============================================================
  _buildBlocks() {
    const rng = this.rng;
    const facadeSides = new Map();  // material → geos[]
    const roofGeos = [];
    const signData = [];             // letreiros de loja

    const palettes = {
      [DISTRICTS.CENTRO]: ['#7d94a8', '#8fa3b8', '#6a7f96', '#9db1c2', '#5d7186'],
      [DISTRICTS.COMERCIO]: ['#c9a17a', '#d4b48c', '#b98f6d', '#cf9f7f', '#a8865f'],
      [DISTRICTS.RESIDENCIAL]: ['#e0c9a6', '#d9b88f', '#cbb594', '#e8d8b8'],
      [DISTRICTS.JARDINS]: ['#dfd2b8', '#cfc0a2', '#d8c7a8', '#c4b295'],
      [DISTRICTS.INDUSTRIA]: ['#9aa0a8', '#8d939c', '#a5abb3'],
      [DISTRICTS.DOCA]: ['#7f8a94', '#8d98a2', '#74808b', '#98a3ad'],
    };
    // materiais de fachada (cache por distrito+cor)
    const matCache = new Map();
    const facadeMat = (district, color) => {
      const key = district + color;
      if (!matCache.has(key)) {
        const style = district === DISTRICTS.CENTRO ? 'tower' : 'block';
        const tex = TX.facadeTexture(color, style);
        const m = new THREE.MeshStandardMaterial({
          map: tex.map, roughness: .85, metalness: .05,
          emissiveMap: tex.emissive, emissive: new THREE.Color('#ffffff'), emissiveIntensity: 0,
        });
        this.emissiveMats.push(m);
        matCache.set(key, m);
      }
      return matCache.get(key);
    };

    const addBuilding = (cx, cz, w, h, d, district) => {
      const pal = palettes[district] || palettes[DISTRICTS.COMERCIO];
      const mat = facadeMat(district, rng.pick(pal));
      let geo = new THREE.BoxGeometry(w, h, d);
      // escala UV por face para janelas de 12m
      const uv = geo.attributes.uv;
      const scales = [
        [d / 12, h / 12], [d / 12, h / 12],   // ±x
        [w / 12, d / 12], [w / 12, d / 12],   // ±y (coberto pelo telhado)
        [w / 12, h / 12], [w / 12, h / 12],   // ±z
      ];
      for (let f = 0; f < 6; f++)
        for (let v = 0; v < 4; v++) {
          const i = f * 4 + v;
          uv.setXY(i, uv.getX(i) * scales[f][0], uv.getY(i) * scales[f][1]);
        }
      geo.translate(cx, h / 2 + 0.1, cz);
      if (!facadeSides.has(mat)) facadeSides.set(mat, []);
      facadeSides.get(mat).push(geo);

      const roof = new THREE.PlaneGeometry(w, d);
      roof.rotateX(-Math.PI / 2);
      roof.translate(cx, h + 0.12, cz);
      roofGeos.push(roof);

      this.grid.addBox(cx, cz, w / 2, d / 2, 0, h + 1);
      // detalhes de cobertura
      if (district === DISTRICTS.CENTRO && rng.chance(.6)) {
        const boxTop = new THREE.BoxGeometry(w * .3, 2.5, d * .3);
        boxTop.translate(cx + rng.range(-w * .2, w * .2), h + 1.35, cz + rng.range(-d * .2, d * .2));
        roofGeos.push(boxTop);
      }
    };

    for (let bj = 0; bj < NB; bj++)
      for (let bi = 0; bi < NB; bi++) {
        const d = this.districtMap[bj * NB + bi];
        const x0 = R(bi) + ROAD_W / 2 + SIDE + 1, z0 = R(bj) + ROAD_W / 2 + SIDE + 1;
        const inner = 48; // 56 - 2*4

        if (bi === 7 && bj === 6) continue; // PRAÇA DA VERO — sem prédios (torre da rádio)
        if (d === DISTRICTS.PARQUE) { this._buildParkBlock(bi, bj); continue; }
        if (d === DISTRICTS.PRAIA) {
          // quadras de frente pro mar: lote de estacionamento + lanchonete
          if (rng.chance(.5)) addBuilding(x0 + 12, z0 + 12, 16, 6, 12, DISTRICTS.COMERCIO);
          continue;
        }

        if (d === DISTRICTS.CENTRO) {
          const n = rng.int(1, 2);
          if (n === 1) {
            const w = rng.range(26, 36), dd = rng.range(26, 36), h = rng.range(60, 130);
            addBuilding(x0 + 24, z0 + 24, w, h, dd, d);
            if (rng.chance(.5)) addBuilding(x0 + 24, z0 + 24, w * .6, h * 1.25, dd * .6, d); // topo em degrau
          } else {
            const h1 = rng.range(50, 100), h2 = rng.range(40, 90);
            addBuilding(x0 + 12, z0 + 12, 20, h1, 20, d);
            addBuilding(x0 + 36, z0 + 36, 20, h2, 20, d);
          }
        } else if (d === DISTRICTS.DOCA || d === DISTRICTS.INDUSTRIA) {
          // galpões + containeres
          const w = rng.range(34, 44), dd = rng.range(20, 28), h = rng.range(9, 14);
          const ox = rng.range(2, 10), oz = rng.range(6, 14);
          addBuilding(x0 + ox + w / 2, z0 + 24, w, h, dd, d);
          addBuilding(x0 + 38, z0 + oz + dd / 2, 14, h * .8, 16, d);
          // containeres empilhados (decorativos, colidíveis)
          const conts = rng.int(2, 5);
          for (let k = 0; k < conts; k++) {
            const ccx = x0 + rng.range(4, inner - 6), ccz = z0 + rng.range(30, inner - 4);
            const col = ['#b8452f', '#2f6cb8', '#c9a02f', '#3fa06a'][rng.int(0, 3)];
            const cg = new THREE.BoxGeometry(12, 2.8, 5);
            cg.translate(ccx, 1.5, ccz);
            roofGeos.push(cg); // reutiliza material telhado? não — separado abaixo
            (this._contGeos || (this._contGeos = [])).push({ cg, col });
            this.grid.addBox(ccx, ccz, 6, 2.5, 0, 3);
          }
        } else if (d === DISTRICTS.JARDINS || d === DISTRICTS.RESIDENCIAL) {
          // casas com quintal (2x2)
          for (let hx = 0; hx < 2; hx++)
            for (let hz = 0; hz < 2; hz++) {
              if (rng.chance(.18)) continue; // lote vazio
              const cx = x0 + 12 + hx * 24 + rng.range(-2, 2);
              const cz = z0 + 12 + hz * 24 + rng.range(-2, 2);
              const w = rng.range(10, 14), dd = rng.range(8, 12), h = rng.range(4.5, 7);
              addBuilding(cx, cz, w, h, dd, d);
              // telhado piramidal (visual)
              const roofH = 1.6 + rng.range(0, 0.8);
              const rgeo = new THREE.ConeGeometry(1, 1, 4);
              rgeo.rotateY(Math.PI / 4);
              rgeo.scale(w * 0.78, roofH, dd * 0.62);
              rgeo.translate(cx, h + 0.1 + roofH / 2, cz);
              roofGeos.push(rgeo);
            }
        } else {
          // COMÉRCIO: 3-4 prédios médios com letreiros
          for (let hx = 0; hx < 2; hx++)
            for (let hz = 0; hz < 2; hz++) {
              if (hx === 1 && hz === 1 && rng.chance(.4)) continue;
              const cx = x0 + 12 + hx * 24, cz = z0 + 12 + hz * 24;
              const w = rng.range(18, 22), dd = rng.range(16, 22), h = rng.range(10, 26);
              addBuilding(cx, cz, w, h, dd, d);
              if (rng.chance(.85)) {
                const faceNorth = hz === 0;
                signData.push({
                  x: cx,
                  z: faceNorth ? cz - dd / 2 - 0.06 : cz + dd / 2 + 0.06,
                  w: Math.min(w * .8, 14),
                  rot: faceNorth ? Math.PI : 0,
                });
              }
            }
        }

        // vagas de estacionamento na borda das ruas
        const roadEdge = R(bi) + 8 + 1.2;
        this.parkingSpots.push({ x: x0 + 8, z: roadEdge + 3.2, heading: Math.PI / 2 });
        this.parkingSpots.push({ x: x0 + 32, z: R(bj + 1) - 1.2 - 3.2, heading: -Math.PI / 2 });
      }

    // mesclar fachadas por material
    for (const [mat, geos] of facadeSides) {
      const m = new THREE.Mesh(mergeGeometries(geos, false), mat);
      m.castShadow = true; m.receiveShadow = true;
      this.scene.add(m);
    }
    // telhados
    const roofMat = new THREE.MeshStandardMaterial({ map: TX.roofTexture(), roughness: .9 });
    const roofMesh = new THREE.Mesh(mergeGeometries(roofGeos, false), roofMat);
    roofMesh.castShadow = true; roofMesh.receiveShadow = true;
    this.scene.add(roofMesh);
    this.roofMesh = roofMesh;

    // containeres coloridos (por cor)
    if (this._contGeos) {
      const byColor = new Map();
      for (const { cg, col } of this._contGeos) {
        if (!byColor.has(col)) byColor.set(col, []);
        byColor.get(col).push(cg);
      }
      for (const [col, geos] of byColor) {
        const m = new THREE.Mesh(mergeGeometries(geos, false),
          new THREE.MeshStandardMaterial({ color: col, roughness: .8, metalness: .2 }));
        m.castShadow = true;
        this.scene.add(m);
      }
    }

    this._buildShopSigns(signData);
  }

  _buildShopSigns(signData) {
    const mats = [];
    for (let i = 0; i < Math.min(signData.length, 46); i++) {
      const s = signData[i];
      const tex = TX.shopSignTexture(i);
      const mat = new THREE.MeshStandardMaterial({
        map: tex, emissiveMap: tex, emissive: '#ffffff', emissiveIntensity: 0, roughness: .6,
      });
      this.emissiveMats.push(mat);
      mats.push(mat);
    }
    const geos = [];
    signData.forEach((s, i) => {
      if (i >= mats.length) return;
      const g = new THREE.PlaneGeometry(s.w, s.w * 0.24);
      g.rotateY(s.rot);
      g.translate(s.x, 4.6, s.z + 0);
      geos.push({ g, mat: mats[i % mats.length] });
    });
    const byMat = new Map();
    for (const { g, mat } of geos) {
      if (!byMat.has(mat)) byMat.set(mat, []);
      byMat.get(mat).push(g);
    }
    for (const [mat, gs] of byMat) {
      const m = new THREE.Mesh(mergeGeometries(gs, false), mat);
      this.scene.add(m);
    }
    this.signMats = [...byMat.keys()];
  }

  // ============================================================
  // PARQUE
  // ============================================================
  _buildParkBlock(bi, bj) {
    const cx = R(bi) + 8 + 28, cz = R(bj) + 8 + 28;
    const rng = this.rng;
    if (bi === 3 && bj === 4) {  // um único lago central no parque
    // lago
    const pond = new THREE.Mesh(new THREE.CircleGeometry(14, 28), this.waterMat || new THREE.MeshStandardMaterial({ color: '#2a7fb8' }));
    pond.rotation.x = -Math.PI / 2;
    pond.position.set(cx, 0.1, cz);
    this.scene.add(pond);
    // borda do lago
    const rim = new THREE.Mesh(new THREE.RingGeometry(14, 15.5, 28),
      new THREE.MeshStandardMaterial({ map: TX.sidewalkTexture(), roughness: .9 }));
    rim.rotation.x = -Math.PI / 2;
    rim.position.set(cx, 0.11, cz);
    this.scene.add(rim);
    this._parkPond = { x: cx, z: cz, r: 15.5 };
    }
    // árvores do parque registradas em _buildProps via district check
  }

  // ============================================================
  // PROPS: postes, árvores, palmeiras, hidrantes, bancos, lixeiras
  // ============================================================
  _buildProps() {
    const rng = this.rng;
    const treeT = [], treeC = [], palmT = [], palmC = [];
    const lampP = [], lampB = [];
    const hydrants = [], benches = [], bins = [], bushG = [];
    const dummy = new THREE.Object3D();

    const addTree = (x, z, scale, palm = false) => {
      dummy.position.set(x, 0, z);
      dummy.rotation.y = rng.range(0, Math.PI * 2);
      dummy.scale.setScalar(scale);
      dummy.updateMatrix();
      if (palm) { palmT.push(dummy.matrix.clone()); palmC.push(dummy.matrix.clone()); }
      else { treeT.push(dummy.matrix.clone()); treeC.push(dummy.matrix.clone()); }
      this.grid.addBox(x, z, 0.5, 0.5, 0, 3);
    };

    for (let bj = 0; bj < NB; bj++)
      for (let bi = 0; bi < NB; bi++) {
        const d = this.districtMap[bj * NB + bi];
        const x0 = R(bi) + 8, z0 = R(bj) + 8;
        // postes nas esquinas + meio de quadra
        for (const [ox, oz] of [[4, 4], [28, 2], [54, 4], [2, 28], [54, 52], [52, 54], [4, 52]]) {
          dummy.position.set(x0 + ox, 0, z0 + oz);
          dummy.rotation.set(0, 0, 0); dummy.scale.setScalar(1);
          dummy.updateMatrix();
          lampP.push(dummy.matrix.clone());
          lampB.push(dummy.matrix.clone());
          this.lampPositions.push({ x: x0 + ox, z: z0 + oz });
        }
        // vegetação por distrito
        if (d === DISTRICTS.PARQUE) {
          for (let k = 0; k < 9; k++) {
            const tx = x0 + rng.range(6, 50), tz = z0 + rng.range(6, 50);
            if (this._parkPond && Math.hypot(tx - this._parkPond.x, tz - this._parkPond.z) < 19) continue;
            addTree(tx, tz, rng.range(.9, 1.5));
          }
          // bancos ao redor do lago
          for (let a = 0; a < 5; a++) {
            const ang = a / 5 * Math.PI * 2;
            dummy.position.set(this._parkPond.x + Math.cos(ang) * 18, 0, this._parkPond.z + Math.sin(ang) * 18);
            dummy.rotation.set(0, -ang, 0); dummy.scale.setScalar(1); dummy.updateMatrix();
            benches.push(dummy.matrix.clone());
          }
        }
        if (d === DISTRICTS.JARDINS || d === DISTRICTS.RESIDENCIAL) {
          for (let k = 0; k < 6; k++)
            addTree(x0 + rng.range(5, 51), z0 + rng.range(5, 51), rng.range(.7, 1.2), d === DISTRICTS.JARDINS && rng.chance(.2));
          for (let k = 0; k < 4; k++) {
            dummy.position.set(x0 + rng.range(6, 50), 0, z0 + rng.range(6, 50));
            dummy.rotation.set(0, rng.range(0, 6), 0); dummy.scale.setScalar(rng.range(.5, .9));
            dummy.updateMatrix(); bushG.push(dummy.matrix.clone());
          }
        }
        if (d === DISTRICTS.PRAIA) {
          for (let k = 0; k < 3; k++)
            addTree(x0 + rng.range(10, 46), z0 + rng.range(30, 52), rng.range(1, 1.5), true);
        }
        // hidrantes e lixeiras em esquinas comerciais
        if (d === DISTRICTS.COMERCIO || d === DISTRICTS.CENTRO) {
          dummy.position.set(x0 + 3, 0, z0 + 8); dummy.rotation.set(0, 0, 0);
          dummy.scale.setScalar(1); dummy.updateMatrix(); hydrants.push(dummy.matrix.clone());
          dummy.position.set(x0 + 50, 0, z0 + 3); dummy.updateMatrix(); bins.push(dummy.matrix.clone());
        }
      }

    // palmeiras na orla e no píer
    for (let i = 0; i < 40; i++) {
      addTree(rng.range(20, T - 20), T + 12 + rng.range(0, 20), rng.range(1, 1.6), true);
    }
    for (let i = 0; i < 26; i++) { // palmeiras na doca norte
      addTree(rng.range(20, T - 20), -rng.range(10, 26), rng.range(.9, 1.4), true);
    }
    // árvores espalhadas na mata leste/oeste
    for (let i = 0; i < 60; i++) {
      const side = rng.chance(.5);
      addTree(side ? rng.range(-170, -10) : rng.range(T + 10, T + 170), rng.range(0, T), rng.range(1, 1.8));
    }

    // ---- instanced meshes ----
    const inst = (geo, mat, mats, castShadow = true) => {
      if (!mats.length) return null;
      const im = new THREE.InstancedMesh(geo, mat, mats.length);
      mats.forEach((m, i) => im.setMatrixAt(i, m));
      im.instanceMatrix.needsUpdate = true;
      im.castShadow = castShadow; im.receiveShadow = true;
      this.scene.add(im);
      return im;
    };

    // árvores
    const trunkMat = new THREE.MeshStandardMaterial({ color: '#6b4a2f', roughness: 1 });
    const crownMat = new THREE.MeshStandardMaterial({ color: '#2f8f4a', roughness: 1 });
    inst(new THREE.CylinderGeometry(.22, .3, 2.4, 5).translate(0, 1.2, 0), trunkMat, treeT);
    inst(new THREE.IcosahedronGeometry(1.6, 1).translate(0, 3.1, 0), crownMat, treeC);
    // palmeiras
    const palmTrunk = new THREE.MeshStandardMaterial({ color: '#8a6a45', roughness: 1 });
    const palmLeaf = new THREE.MeshStandardMaterial({ color: '#3fae5c', roughness: 1 });
    inst(new THREE.CylinderGeometry(.18, .28, 6.5, 5).translate(0, 3.25, 0), palmTrunk, palmT);
    const leafGeo = new THREE.ConeGeometry(2.6, 1.2, 6);
    leafGeo.rotateX(Math.PI * .32); leafGeo.translate(0, 6.8, 0);
    inst(leafGeo, palmLeaf, palmC);
    // arbustos
    inst(new THREE.IcosahedronGeometry(.8, 1).translate(0, .6, 0),
      new THREE.MeshStandardMaterial({ color: '#3a9a52', roughness: 1 }), bushG, false);

    // ---- postes de iluminação ----
    const poleGeo = mergeGeometries([
      new THREE.CylinderGeometry(.09, .12, 7, 6).translate(0, 3.5, 0),
      new THREE.CylinderGeometry(.06, .06, 2.2, 5).rotateZ(Math.PI / 2).translate(1.05, 6.9, 0),
    ], false);
    this.lampBulbMat = new THREE.MeshStandardMaterial({
      color: '#ffe9b0', emissive: '#ffdf9e', emissiveIntensity: 0, roughness: .4,
    });
    inst(poleGeo, new THREE.MeshStandardMaterial({ color: '#3a4048', roughness: .8, metalness: .4 }), lampP);
    inst(new THREE.SphereGeometry(.28, 8, 6).translate(2.05, 6.85, 0), this.lampBulbMat, lampB, false);
    this.emissiveMats.push(this.lampBulbMat);

    // hidrantes
    const hydMat = new THREE.MeshStandardMaterial({ color: '#c43a2a', roughness: .7 });
    const hydGeo = mergeGeometries([
      new THREE.CylinderGeometry(.22, .26, 1, 8).translate(0, .5, 0),
      new THREE.SphereGeometry(.3, 8, 6).translate(0, 1.05, 0),
    ], false);
    inst(hydGeo, hydMat, hydrants, false);
    // lixeiras
    inst(new THREE.CylinderGeometry(.35, .3, 1.1, 8).translate(0, .55, 0),
      new THREE.MeshStandardMaterial({ color: '#4a5a4a', roughness: .8 }), bins, false);
    // bancos
    const benchMat = new THREE.MeshStandardMaterial({ color: '#7a5c3a', roughness: .9 });
    const benchGeo = mergeGeometries([
      new THREE.BoxGeometry(2.2, .12, .6).translate(0, .55, 0),
      new THREE.BoxGeometry(2.2, .5, .1).translate(0, .85, -.28),
      new THREE.BoxGeometry(.12, .5, .5).translate(-.95, .28, 0),
      new THREE.BoxGeometry(.12, .5, .5).translate(.95, .28, 0),
    ], false);
    inst(benchGeo, benchMat, benches, false);

    this._billboards();
  }

  _billboards() {
    const rng = this.rng;
    const spots = [
      [R(4) + 8 + 4, R(2) + 8 + 10, 0], [R(9) + 8 + 10, R(6) + 8 + 4, Math.PI / 2],
      [R(2) + 8 + 24, R(8) + 8 + 44, Math.PI], [R(11) + 8 + 6, R(9) + 8 + 24, -Math.PI / 2],
      [R(6) + 8 + 44, R(12) + 8 + 6, Math.PI], [R(0) + 8 + 30, R(13) + 8 + 40, Math.PI / 2],
    ];
    spots.forEach((s, i) => {
      const tex = TX.billboardTexture(i);
      const mat = new THREE.MeshStandardMaterial({
        map: tex, emissiveMap: tex, emissive: '#ffffff', emissiveIntensity: 0, roughness: .7,
        side: THREE.DoubleSide,
      });
      this.emissiveMats.push(mat);
      const g = new THREE.Group();
      const board = new THREE.Mesh(new THREE.PlaneGeometry(12, 5.4), mat);
      board.position.y = 8.5;
      g.add(board);
      const frame = new THREE.Mesh(new THREE.BoxGeometry(12.6, 6, .4),
        new THREE.MeshStandardMaterial({ color: '#2a2e36', roughness: .8 }));
      frame.position.y = 8.5; frame.position.z = -0.28;
      g.add(frame);
      for (const px of [-4, 4]) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(.16, .2, 6, 6),
          new THREE.MeshStandardMaterial({ color: '#33363e' }));
        leg.position.set(px, 3, 0);
        g.add(leg);
      }
      g.position.set(s[0], 0, s[1]);
      g.rotation.y = s[2];
      g.traverse(o => { o.castShadow = true; });
      this.scene.add(g);
      this.grid.addBox(s[0], s[1], 3, 1.2, 0, 12);
    });
  }

  // ============================================================
  // SEMÁFOROS — estado lógico global + pool visual instanciado
  // ============================================================
  _buildTrafficLights() {
    // estado lógico
    this.lightPhase = 0; // 0..4 (NS verde, NS amarelo, EW verde, EW amarelo)
    this.lightTimer = 0;
    const CYCLE = [7, 2, 7, 2];
    this._cycle = CYCLE;

    // pool visual: 24 cruzamentos próximos ao jogador
    const SLOTS = 24;
    const poleGeo = mergeGeometries([
      new THREE.CylinderGeometry(.08, .1, 5.4, 6).translate(0, 2.7, 0),
      new THREE.CylinderGeometry(.05, .05, 3, 4).rotateX(Math.PI / 2).translate(0, 5.2, 1.5),
    ], false);
    const poleMat = new THREE.MeshStandardMaterial({ color: '#2c3038', roughness: .7, metalness: .3 });
    this._tlPoles = new THREE.InstancedMesh(poleGeo, poleMat, SLOTS);
    this._tlPoles.castShadow = true;
    this._tlLamps = new THREE.InstancedMesh(new THREE.SphereGeometry(.22, 8, 6), new THREE.MeshBasicMaterial({ color: '#ffffff' }), SLOTS * 6);
    this.scene.add(this._tlPoles, this._tlLamps);
    this._tlAssign = new Array(SLOTS).fill(null);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < SLOTS; i++) {
      dummy.position.set(0, -100, 0); dummy.updateMatrix();
      this._tlPoles.setMatrixAt(i, dummy.matrix);
      for (let l = 0; l < 6; l++) {
        dummy.position.set(0, -100, 0); dummy.updateMatrix();
        this._tlLamps.setMatrixAt(i * 6 + l, dummy.matrix);
        this._tlLamps.setColorAt(i * 6 + l, new THREE.Color('#000'));
      }
    }
    this._tlColorDirty = true;
    this._tlRetimer = 0;
  }

  // estado do semáforo no cruzamento (i,j) p/ eixo: 'ns' ou 'ew'
  // retorna 'green' | 'yellow' | 'red'
  lightState(i, j, axis) {
    const off = ((i * 3 + j * 5) % 2) * 9; // defasagem entre cruzamentos
    let t = (this.lightClock + off) % 18;
    if (t < 7) return axis === 'ns' ? 'green' : 'red';
    if (t < 9) return axis === 'ns' ? 'yellow' : 'red';
    if (t < 16) return axis === 'ew' ? 'green' : 'red';
    return axis === 'ew' ? 'yellow' : 'red';
  }

  updateLights(dt) {
    this.lightClock = (this.lightClock || 0) + dt;
    // pool visual — reatribuição a cada 0.8s
    this._tlRetimer -= dt;
    if (this._tlRetimer <= 0) {
      this._tlRetimer = 0.8;
      this._reassignTrafficLights();
    }
    if (this._tlColorDirty) {
      this._tlLamps.instanceColor.needsUpdate = true;
      this._tlColorDirty = false;
    }
  }

  _reassignTrafficLights(playerPos) {
    // chamado com G.city._playerPos definido por main
    const pp = this._playerPos || { x: T / 2, z: T / 2 };
    const SLOTS = 24;
    const near = [];
    const pi = clamp(Math.round((pp.x - 8) / P), 0, NB);
    const pj = clamp(Math.round((pp.z - 8) / P), 0, NB);
    for (let i = Math.max(0, pi - 2); i <= Math.min(NB, pi + 2); i++)
      for (let j = Math.max(0, pj - 2); j <= Math.min(NB, pj + 2); j++)
        near.push([i, j]);
    near.sort((a, b) => Math.hypot(R(a[0]) - pp.x, R(a[1]) - pp.z) - Math.hypot(R(b[0]) - pp.x, R(b[1]) - pp.z));
    const chosen = near.slice(0, SLOTS);
    const dummy = new THREE.Object3D();
    const GREEN = new THREE.Color('#2dff6a'), YELLOW = new THREE.Color('#ffdf3a'), RED = new THREE.Color('#ff3838');
    for (let s = 0; s < SLOTS; s++) {
      const c = chosen[s];
      if (!c) { // esconde
        dummy.position.set(0, -100, 0); dummy.updateMatrix();
        this._tlPoles.setMatrixAt(s, dummy.matrix);
        for (let l = 0; l < 6; l++) { this._tlLamps.setMatrixAt(s * 6 + l, dummy.matrix); }
        continue;
      }
      const [i, j] = c;
      const x = R(i), z = R(j);
      // poste no canto nordeste do cruzamento
      const px = x + 9.2, pz = z - 9.2;
      dummy.position.set(px, 0, pz);
      dummy.rotation.set(0, 0, 0); dummy.updateMatrix();
      this._tlPoles.setMatrixAt(s, dummy.matrix);
      this._tlPoles.instanceMatrix.needsUpdate = true;
      // cabeça A: faceando o tráfego NS (vindo do sul) — braço p/ -z
      // cabeça B: faceando tráfego EW (vindo do leste) — braço p/ +x
      const heads = [
        { dirx: 0, dirz: -1 }, // A
        { dirx: 1, dirz: 0 },  // B
      ];
      heads.forEach((hd, h) => {
        const axis = hd.dirx !== 0 ? 'ew' : 'ns';
        const state = this.lightState(i, j, axis);
        const base = s * 6 + h * 3;
        // posição das 3 lâmpadas verticais na ponta do braço
        const bx = px + hd.dirx * 3, bz = pz + hd.dirz * 3;
        for (let l = 0; l < 3; l++) {
          dummy.position.set(bx, 5.0 - l * 0.55, bz);
          dummy.updateMatrix();
          this._tlLamps.setMatrixAt(base + l, dummy.matrix);
          const want = l === 0 ? 'red' : l === 1 ? 'yellow' : 'green';
          this._tlLamps.setColorAt(base + l, state === want ? (want === 'green' ? GREEN : want === 'yellow' ? YELLOW : RED) : new THREE.Color('#1a1a1a'));
        }
      });
      this._tlLamps.instanceMatrix.needsUpdate = true;
      this._tlColorDirty = true;
    }
  }

  // ============================================================
  // MARCOS: farol, torre de rádio, delegacia, pay-n-spray, loja
  // ============================================================
  _buildLandmarks() {
    const rng = this.rng;
    // ---------- FAROL na ponta do píer ----------
    const lhx = T * 0.72, lhz = T + 8 + 88;
    const lighthouse = new THREE.Group();
    const bodyMat = new THREE.MeshStandardMaterial({ map: TX.facadeTexture('#f0f0f0', 'block').map, roughness: .8 });
    for (let k = 0; k < 4; k++) {
      const r1 = 3.2 - k * 0.6, h = 3;
      const seg = new THREE.Mesh(new THREE.CylinderGeometry(r1 - 0.5, r1, h, 12),
        k % 2 ? new THREE.MeshStandardMaterial({ color: '#e8e8e8', roughness: .8 }) : new THREE.MeshStandardMaterial({ color: '#c43a2a', roughness: .8 }));
      seg.position.y = k * 3 + 1.5;
      seg.castShadow = true;
      lighthouse.add(seg);
    }
    const lampRoom = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.6, 1.8, 10),
      new THREE.MeshStandardMaterial({ color: '#8fd8ff', emissive: '#8fd8ff', emissiveIntensity: .6, roughness: .3 }));
    lampRoom.position.y = 12.9;
    lighthouse.add(lampRoom);
    const roof = new THREE.Mesh(new THREE.ConeGeometry(2, 1.6, 10), new THREE.MeshStandardMaterial({ color: '#c43a2a' }));
    roof.position.y = 14.6;
    lighthouse.add(roof);
    this.beacon = new THREE.Mesh(new THREE.SphereGeometry(.5, 8, 6),
      new THREE.MeshBasicMaterial({ color: '#ffe9b0' }));
    this.beacon.position.y = 12.9;
    lighthouse.add(this.beacon);
    // feixe rotativo (cone transparente)
    this.beam = new THREE.Mesh(new THREE.ConeGeometry(2.2, 26, 8, 1, true),
      new THREE.MeshBasicMaterial({ color: '#ffe9b0', transparent: true, opacity: .12, side: THREE.DoubleSide, depthWrite: false }));
    this.beam.rotation.z = Math.PI / 2;
    this.beam.position.set(0, 12.9, 0);
    lighthouse.add(this.beam);
    lighthouse.position.set(lhx, 1.6, lhz);
    this.scene.add(lighthouse);
    this.grid.addBox(lhx, lhz, 3, 3, 0, 16);
    this.locations.lighthouse = { x: lhx, z: lhz };

    // ---------- TORRE VERO FM (topo do Centro) ----------
    const tx = R(7) + 8 + 24, tz = R(6) + 8 + 24;
    const tower = new THREE.Group();
    const metal = new THREE.MeshStandardMaterial({ color: '#d05050', roughness: .5, metalness: .2 });
    for (let k = 0; k < 5; k++) {
      const w = 6 - k * 1.05;
      const seg = new THREE.Mesh(new THREE.BoxGeometry(w, 8, w), metal);
      seg.rotation.y = Math.PI / 4; // perfil losango: silhueta de mastro
      seg.position.y = 4 + k * 8;
      seg.castShadow = true;
      tower.add(seg);
    }
    // travessas de acesso
    const crossMat = new THREE.MeshStandardMaterial({ color: '#e0e0e0', roughness: .5 });
    for (let k = 0; k < 3; k++) {
      const br = new THREE.Mesh(new THREE.BoxGeometry(7, .3, .3), crossMat);
      br.position.y = 10 + k * 13;
      br.rotation.y = Math.PI / 4;
      tower.add(br);
      const br2 = br.clone();
      br2.rotation.y = Math.PI / 4 + Math.PI / 2;
      tower.add(br2);
    }
    const antMat = new THREE.MeshStandardMaterial({ color: '#e0e0e0', metalness: .3, roughness: .4 });
    const ant = new THREE.Mesh(new THREE.CylinderGeometry(.12, .2, 16, 6), antMat);
    ant.position.y = 48;
    tower.add(ant);
    this.towerLight = new THREE.Mesh(new THREE.SphereGeometry(.5, 8, 6),
      new THREE.MeshBasicMaterial({ color: '#ff4040' }));
    this.towerLight.position.y = 56.3;
    tower.add(this.towerLight);
    tower.position.set(tx, 0, tz);
    this.scene.add(tower);
    this.grid.addBox(tx, tz, 3, 3, 0, 40);
    this.locations.tower = { x: tx, z: tz };

    // árvores na praça da VERO (para não ficar um vazio)
    const plazaTrees = [[518, 456], [570, 456], [518, 488], [570, 488], [518, 472], [570, 472]];
    const trunkMat2 = new THREE.MeshStandardMaterial({ color: '#6b4a2f', roughness: 1 });
    const crownMat2 = new THREE.MeshStandardMaterial({ color: '#2f8f4a', roughness: 1 });
    for (const [px2, pz2] of plazaTrees) {
      const tg = new THREE.Group();
      const tr = new THREE.Mesh(new THREE.CylinderGeometry(.22, .3, 2.4, 5), trunkMat2);
      tr.position.y = 1.2; tr.castShadow = true;
      const cr = new THREE.Mesh(new THREE.IcosahedronGeometry(1.7, 1), crownMat2);
      cr.position.y = 3.3; cr.castShadow = true;
      tg.add(tr, cr);
      tg.position.set(px2, 0, pz2);
      this.scene.add(tg);
      this.grid.addBox(px2, pz2, 0.5, 0.5, 0, 3);
    }

    // ---------- DELEGACIA (na rua em frente ao Centro) ----------
    const psx = 486, psz = 578;
    this.locations.police = { x: psx, z: psz };
    // ---------- PAY-N-SPRAY (garagem na orla) ----------
    const spx = 300, spz = 1024;
    this.locations.spray = { x: spx, z: spz };
    const sprayMark = this._makeGlow(0x8fd8ff, 2.4);
    sprayMark.position.set(spx, 0.2, spz);
    this.scene.add(sprayMark);
    this.sprayMark = sprayMark;
    // ---------- LOJA DE CARROS (praça da VERO) ----------
    const dlx = 544, dlz = 498;
    this.locations.dealer = { x: dlx, z: dlz };
    const dealerMark = this._makeGlow(0xc69fff, 2.4);
    dealerMark.position.set(dlx, 0.2, dlz);
    this.scene.add(dealerMark);
    // ---------- CASA SEGURA (jardins, na calçada) ----------
    const shx = 812, shz = 443;
    this.locations.safehouse = { x: shx, z: shz };
    const shMark = this._makeGlow(0xffd36e, 2);
    shMark.position.set(shx, 0.2, shz);
    this.scene.add(shMark);
    // ---------- FIM DE MISSÃO: docas (pátio norte) ----------
    this.locations.docks = { x: 308, z: -30 };
    this.locations.taxiHub = { x: 594, z: 300 };
  }

  _makeGlow(color, r) {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 2.4, 18, 1, true),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: .4, side: THREE.DoubleSide, depthWrite: false }));
    return m;
  }

  _updateNightLamps(nf, playerPos, dt) {
    if (!this._nightLamps) {
      this._nightLamps = [];
      for (let i = 0; i < 4; i++) {
        const l = new THREE.PointLight('#ffd9a0', 0, 36, 1.6);
        l.position.y = 6.6;
        this.scene.add(l);
        this._nightLamps.push(l);
      }
      this._lampRetimer = 0;
    }
    this._lampRetimer -= dt;
    if (this._lampRetimer <= 0) {
      this._lampRetimer = 0.9;
      // 4 postes mais próximos do jogador
      const best = [];
      for (const lp of this.lampPositions) {
        const d = (lp.x - playerPos.x) ** 2 + (lp.z - playerPos.z) ** 2;
        if (best.length < 4) { best.push({ d, lp }); best.sort((a, b) => a.d - b.d); }
        else if (d < best[3].d) { best[3] = { d, lp }; best.sort((a, b) => a.d - b.d); }
      }
      best.forEach((b, i) => this._nightLamps[i].position.set(b.lp.x, 6.6, b.lp.z));
    }
    for (const l of this._nightLamps) l.intensity = nf * 26;
  }

  // ============================================================
  // MAPA 2D p/ minimapa
  // ============================================================
  _buildMapImage() {
    const S = 1024;
    const c = document.createElement('canvas');
    c.width = S; c.height = S;
    const ctx = c.getContext('2d');
    const k = S / (T + 130);
    const off = 65;
    const X = v => (v + off) * k;
    ctx.fillStyle = '#1d2733';
    ctx.fillRect(0, 0, S, S);
    // água
    ctx.fillStyle = '#173a5e';
    ctx.fillRect(0, 0, S, X(0));                 // norte
    ctx.fillRect(0, X(T + 60), S, S - X(T + 60)); // sul
    ctx.fillRect(0, 0, X(0), S);                  // oeste
    ctx.fillRect(X(T), 0, S - X(T), S);           // leste  (reparte abaixo)
    // praia
    ctx.fillStyle = '#d8c58c';
    ctx.fillRect(X(0), X(T + 4), X(T) - X(0), X(T + 60) - X(T + 4));
    // blocos
    for (let bj = 0; bj < NB; bj++)
      for (let bi = 0; bi < NB; bi++) {
        const d = this.districtMap[bj * NB + bi];
        ctx.fillStyle = d === DISTRICTS.PARQUE ? '#2e7d4f'
          : d === DISTRICTS.JARDINS ? '#4a5a3a'
          : d === DISTRICTS.CENTRO ? '#5a627a'
          : d === DISTRICTS.INDUSTRIA || d === DISTRICTS.DOCA ? '#4a4a52'
          : d === DISTRICTS.PRAIA ? '#6a5a4a'
          : '#3d4757';
        ctx.fillRect(X(R(bi) + 8), X(R(bj) + 8), 56 * k, 56 * k);
      }
    // ruas
    ctx.strokeStyle = '#c9d3e0';
    ctx.lineWidth = Math.max(2, 16 * k * 0.55);
    for (let i = 0; i <= NB; i++) {
      ctx.beginPath(); ctx.moveTo(X(R(i)), X(0)); ctx.lineTo(X(R(i)), X(T)); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(X(0), X(R(i))); ctx.lineTo(X(T), X(R(i))); ctx.stroke();
    }
    this.mapImage = c;
    this.mapScale = k;
    this.mapOffset = off;
  }

  // ============================================================
  // UPDATE
  // ============================================================
  update(dt, nightFactor, playerPos, hours) {
    this._playerPos = playerPos;
    this.updateLights(dt);
    // emissivos à noite
    const e = nightFactor;
    for (const m of this.emissiveMats) m.emissiveIntensity = e * (m === this.lampBulbMat ? 3.2 : 1.35);
    // poças de luz reais nos postes próximos (só à noite)
    this._updateNightLamps(e, playerPos, dt);
    // farol girando
    if (this.beacon) {
      this._waterT += dt;
      this.beacon.material.color.setHSL(0.11, .8, .5 + .3 * Math.sin(this._waterT * 6));
      this.beam.rotation.y = this._waterT * 0.7;
      this.beam.material.opacity = 0.05 + 0.09 * e;
    }
    if (this.towerLight) this.towerLight.visible = (Math.sin(this._waterT * 4) > 0);
    // água ondulando
    if (this.waterMat) {
      this.waterMat.map.offset.x = Math.sin(this._waterT * 0.1) * 0.05;
      this.waterMat.map.offset.y = this._waterT * 0.008;
    }
  }

  // --------------- consultas de geometria urbana ---------------
  // um ponto (x,z) está na rua (asfalto)?
  onRoad(x, z) {
    const mi = x % P, mj = z % P;
    const inV = mi < ROAD_W / 2 || mi > P - ROAD_W / 2;
    const inH = mj < ROAD_W / 2 || mj > P - ROAD_W / 2;
    return x >= 0 && x <= T && z >= 0 && z <= T && (inV || inH);
  }
  // posição no grid de pedestres do bloco mais próximo
  nearestPedRing(x, z) {
    const bi = clamp(Math.floor((x - 8) / P), 0, NB - 1);
    const bj = clamp(Math.floor((z - 8) / P), 0, NB - 1);
    const x0 = R(bi) + 9.5, z0 = R(bj) + 9.5;
    return { corners: [[x0, z0], [x0 + 53, z0], [x0 + 53, z0 + 53], [x0, z0 + 53]], bi, bj };
  }
}
