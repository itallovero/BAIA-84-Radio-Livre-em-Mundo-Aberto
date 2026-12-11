// ============================================================
// BAÍA 84 — missions.js
// Campanha "VERO FM": 6 missões de história, táxi, corridas,
// vinis ocultos, pay-n-spray e loja de carros.
// ============================================================
import * as THREE from 'three';
import { clamp, dist2D, fmtMoney, fmtTime, rand, randInt, pick } from './utils.js';
import { R, NB, P, T } from './city.js';

const node = (i, j) => ({ x: R(i), z: R(j) });

// ============================================================
export class Missions {
  constructor(G) {
    this.G = G;
    this.index = 0;          // próxima missão da história
    this.active = null;      // {def, step, data}
    this.vinyls = new Set();
    this.taxiFares = 0;
    this.racesWon = 0;
    this.storyDone = 0;
    this._markers = [];
    this._buildWorldMarkers();
  }

  // ---------------- marcadores visuais ----------------
  _makeMarker(x, z, color, r = 2.2) {
    const grp = new THREE.Group();
    const cyl = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 2.6, 20, 1, true),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: .35, side: THREE.DoubleSide, depthWrite: false }));
    cyl.position.y = 1.3;
    grp.add(cyl);
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.35, r * 0.35, 8, 10, 1, true),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: .14, side: THREE.DoubleSide, depthWrite: false }));
    beam.position.y = 4.2;
    grp.add(beam);
    grp.position.set(x, 0, z);
    this.G.scene.add(grp);
    return grp;
  }

  _buildWorldMarkers() {
    const G = this.G, loc = G.city.locations;
    this.storyMarker = this._makeMarker(loc.tower.x, loc.tower.z, 0xffd36e);
    this.taxiMarker = this._makeMarker(loc.taxiHub.x, loc.taxiHub.z, 0x7dffb0);
    this.raceMarker = this._makeMarker(node(11, 2).x, node(11, 2).z, 0xff5aa0);
    // vinis ocultos
    this.vinylMeshes = [];
    const spots = this._vinylSpots();
    spots.forEach((s, i) => {
      const grp = new THREE.Group();
      const disc = new THREE.Mesh(new THREE.CylinderGeometry(.45, .45, .05, 16),
        new THREE.MeshStandardMaterial({ color: '#1a1a1a', roughness: .4 }));
      const label = new THREE.Mesh(new THREE.CylinderGeometry(.18, .18, .06, 12),
        new THREE.MeshStandardMaterial({ color: '#ff5aa0', emissive: '#ff5aa0', emissiveIntensity: .8 }));
      const glow = new THREE.Mesh(new THREE.SphereGeometry(.35, 8, 6),
        new THREE.MeshBasicMaterial({ color: '#ff9d5c', transparent: true, opacity: .3 }));
      glow.position.y = .3;
      grp.add(disc, label, glow);
      grp.position.set(s.x, 0.5, s.z);
      G.scene.add(grp);
      this.vinylMeshes.push(grp);
    });
  }

  _vinylSpots() {
    return [
      node(3, 4), { x: T * .72, z: T + 70 }, { x: T * .72, z: T + 92 },   // cruzamento, píer, farol
      { x: R(0) + 2, z: R(2) + 2 }, { x: R(13) - 2, z: R(11) - 2 },       // cantos do mapa
      node(6, 6), { x: R(8) + 4, z: R(5) + 4 },
      node(2, 9), node(10, 8),
      { x: 326, z: 896 }, { x: R(7) + 30, z: R(13) },                     // praia
      { x: R(1) + 38, z: R(3) }, { x: T / 2, z: T + 40 },                  // docas, praia
      node(9, 3), node(12, 7),
    ];
  }

  // ============================================================
  // DEFINIÇÃO DAS MISSÕES DA HISTÓRIA
  // ============================================================
  storyDefs() {
    const G = this.G, loc = G.city.locations;
    const self = this;
    return [
      // ---------- 1. RÁDIO PIRATA ----------
      {
        title: 'RÁDIO PIRATA',
        brief: 'A locutora Duda Marés convidou você para conhecer a VERO FM, a rádio pirata que incomoda o prefeito. Vá até a torre no Centro.',
        reward: 150,
        startPos: loc.tower,
        markers: [loc.tower],
        steps: [
          {
            text: 'Vá até a torre da VERO FM (marcador amarelo)',
            init() { G.hud.dialog('DUDA MARÉS (RÁDIO)', 'Rafa! Chega perto da torre que a gente conversa sem o prefeito escutar.'); },
            update(dt) {
              return dist2D(G.player.pos.x, G.player.pos.z, loc.tower.x, loc.tower.z) < 7;
            },
          },
          {
            text: 'Fale com Duda (pressione E)',
            init() { G.hud.hint('Pressione <b>E</b> para conversar'); },
            update() {
              return G.input.hit('enter') && dist2D(G.player.pos.x, G.player.pos.z, loc.tower.x, loc.tower.z) < 7;
            },
          },
        ],
        onDone() {
          G.hud.dialog('DUDA MARÉS', 'Seja bem-vindo à tripulação, Farol! Tem um pacote urgente pra entregar nas Docas. O RELÓGIO NÃO PERDOA.');
        },
      },
      // ---------- 2. PRIMEIRA ENTREGA ----------
      {
        title: 'PRIMEIRA ENTREGA',
        brief: 'Açougue da VERO FM: leve o pacote até as Docas Norte em 80 segundos. Use um carro — roube, pegue o seu, o que for preciso.',
        reward: 300,
        startPos: loc.docks,
        time: 80,
        markers: [loc.docks],
        steps: [
          {
            text: 'Entregue o pacote nas Docas Norte antes do tempo acabar',
            init() {
              G.hud.dialog('DUDA MARÉS (RÁDIO)', 'Pacote quente saindo do forno! Corre, Farol!');
            },
            update(dt) {
              return dist2D(G.player.pos.x, G.player.pos.z, loc.docks.x, loc.docks.z) < 8;
            },
          },
        ],
        onDone() {
          G.hud.dialog('SEU TIÃO (DOCAS)', 'Entrega certinha, moleque! Opa… dei uma olhada no pacote, tem um transmissor aí. Curioso…');
          G.hud.toast('Táxi liberado! Procure o marcador verde no mapa.', 'good');
        },
      },
      // ---------- 3. SINAL NA RUA ----------
      {
        title: 'SINAL NA RUA',
        brief: 'O prefeito derrubou a antena principal. Instale repetidores em 3 pontos da cidade — em 2 minutos e meio.',
        reward: 500,
        startPos: node(3, 11),
        time: 150,
        markers: [node(3, 11), node(11, 9), node(6, 1)],
        steps: [
          {
            text: 'Instale o repetidor 1 de 3 (noroeste)',
            update() {
              const p = node(3, 11);
              if (dist2D(G.player.pos.x, G.player.pos.z, p.x, p.z) < 8) {
                G.audio.blip(880, .2, 'sine', .2);
                G.hud.toast('Repetidor 1 instalado!', 'good');
                return true;
              }
              return false;
            },
          },
          {
            text: 'Instale o repetidor 2 de 3 (leste)',
            update() {
              const p = node(11, 9);
              if (dist2D(G.player.pos.x, G.player.pos.z, p.x, p.z) < 8) {
                G.audio.blip(880, .2, 'sine', .2);
                G.hud.toast('Repetidor 2 instalado!', 'good');
                return true;
              }
              return false;
            },
          },
          {
            text: 'Instale o repetidor 3 de 3 (norte)',
            update() {
              const p = node(6, 1);
              if (dist2D(G.player.pos.x, G.player.pos.z, p.x, p.z) < 8) {
                G.audio.blip(880, .2, 'sine', .2);
                G.hud.toast('Repetidor 3 instalado!', 'good');
                return true;
              }
              return false;
            },
          },
        ],
        onDone() {
          G.hud.dialog('DUDA MARÉS (RÁDIO)', 'SINAL RESTAURADO! A cidade inteira está ouvindo a verdade, Farol!');
        },
      },
      // ---------- 4. FRANGO NO FREIO ----------
      {
        title: 'FRANGO NO FREIO',
        brief: 'A van "Mensageira da VERO" foi confiscada pela prefeitura. Recupere-a na Zona Industrial e leve ao Pay-n-Spray. Ela está recheada de provas!',
        reward: 700,
        startPos: { x: R(1) + 34, z: R(3) },
        markers: null, // dinâmico
        steps: [
          {
            text: 'Roube a van Mensageira na Zona Industrial',
            init() {
              const x = R(1) + 34, z = R(3);
              const v = G.vehicles.spawnSpecific('van', x, z, Math.PI / 2);
              v.mesh.traverse(o => {
                if (o.material && o.material.color && o.isMesh) {
                  o.material = o.material.clone();
                  o.material.color.set('#e0337f');
                }
              });
              this.van = v;
              self._missionVehicle = v;
              self._dynMarkers = [self._makeMarker(x, z, 0xffd36e)];
              G.hud.dialog('DUDA MARÉS (RÁDIO)', 'A van está no pátio da prefeitura. Ela é nossa prova viva. Vai com tudo!');
            },
            update() {
              return G.player.inVehicle === this.van;
            },
          },
          {
            text: 'A polícia achou o roubo! Chegue ao Pay-n-Spray com a van em bom estado',
            init() {
              G.police.reportCrime(2.5);
              self._missionVehicle = this.van;
              G.hud.hint('Marcador <b>azul</b> no mapa: Pay-n-Spray. Não deixem amassar a van!');
            },
            update() {
              if (this.van.hp < 25) { self.failReason = 'A van foi destruída — as provas se perderam!'; return 'fail'; }
              const s = G.city.locations.spray;
              if (G.player.inVehicle === this.van && dist2D(this.van.pos.x, this.van.pos.z, s.x, s.z) < 7) return true;
              return false;
            },
          },
        ],
        cleanup() {
          if (this.van) G.vehicles.remove(this.van);
          self._missionVehicle = null;
        },
        onDone() {
          G.hud.dialog('SEU TIÃO (SPRAY)', 'Van restaurada e ninguém viu nada. Esses documentos vão pro ar hoje mesmo!');
          G.player.money += 0; // recompensa paga no complete()
        },
      },
      // ---------- 5. CORRIDA DO FAROL ----------
      {
        title: 'CORRIDA DO FAROL',
        brief: 'Os corretores do prefeito desafiaram você: corrida até o Farol. Chegue em 1º lugar para provar quem manda nas ruas.',
        reward: 900,
        startPos: node(11, 2),
        markers: null,
        steps: [
          {
            text: 'Vá à largada (marcador rosa)',
            init() {
              const st = node(11, 2);
              self._raceStart = st;
              G.hud.dialog('CORRETOR MISTERIOSO', 'Então você é o "Farol"… vamos ver se anda tão rápido como fala.');
            },
            update() {
              const st = self._raceStart;
              return dist2D(G.player.pos.x, G.player.pos.z, st.x, st.z) < 9;
            },
          },
          {
            text: 'CORRA! Passe pelos checkpoints e vença',
            init() {
              const cps = self._raceCircuit();
              self._startRaceRivals();
              self._raceState = { cps, next: 0, rivals: self._rivals };
              G.hud.dialog('CORRETOR MISTERIOSO', 'LARGOU! Primeiro a contornar o farol!');
            },
            update(dt) {
              return self._raceUpdate(dt);
            },
          },
        ],
        cleanup() { self._raceCleanup(); },
        onDone() {
          G.hud.dialog('DUDA MARÉS (RÁDIO)', 'A cidade viu tudo, Farol! O prefeito está fervendo de raiva!');
        },
      },
      // ---------- 6. A GRANDE TRANSMISSÃO ----------
      {
        title: 'A GRANDE TRANSMISSÃO',
        brief: 'Documentos verificados: é hoje. Proteja a torre enquanto as provas vão ao ar — e depois despiste a polícia de uma vez.',
        reward: 2000,
        startPos: loc.tower,
        markers: [loc.tower],
        steps: [
          {
            text: 'Chegue à torre da VERO FM',
            init() { G.hud.dialog('DUDA MARÉS (RÁDIO)', 'É HOJE! Chega perto da torre, as antenas estão acesas!'); },
            update() {
              return dist2D(G.player.pos.x, G.player.pos.z, loc.tower.x, loc.tower.z) < 9;
            },
          },
          {
            text: 'Proteja a transmissão: sobreviva por 75 segundos!',
            init() {
              G.police.wantedF = 4.4;
              G.hud.updateStars();
              G.hud.dialog('DUDA MARÉS (RÁDIO)', 'ELES VIERAM! Aguente firme enquanto eu leio os documentos no AR!');
              self._surviveT = 75;
            },
            update(dt) {
              self._surviveT -= dt;
              G.hud.timer(self._surviveT);
              if (G.player.dead || G.player.inVehicle === null && G.police.bustT > 2.8) return 'fail';
              if (self._surviveT <= 0) { G.hud.timer(null); return true; }
              return false;
            },
          },
          {
            text: 'Despiste a polícia para concluir a transmissão',
            init() {
              G.hud.dialog('DUDA MARÉS (RÁDIO)', 'Tá no ar! AGORA SOME DAQUI, FAROL!');
              G.hud.hint('Fuja dos policiais ou passe no <b>Pay-n-Spray</b>');
            },
            update() {
              return G.police.wanted === 0;
            },
          },
        ],
        onDone() {
          G.hud.dialog('VERO FM 99.1', '…e era isso, Baía 84: a verdade é nossa. Obrigada, Farol. A cidade é de novo da gente.');
          setTimeout(() => self._endingScreen(), 6000);
        },
      },
    ];
  }

  _raceCircuit() {
    // volta ao redor do mapa, terminando no farol
    return [node(11, 0), node(6, 0), node(2, 1), node(1, 5), node(1, 9), node(4, 12),
      node(9, 13), node(11, 11), node(11, 6), node(11, 3),
      { x: T * .72, z: T + 92 }]; // farol
  }

  // ---------- rivais de corrida ----------
  _startRaceRivals() {
    const G = this.G;
    this._rivals = [];
    const st = node(11, 2);
    const offsets = [[-6, 0], [6, 3], [-2, -6]];
    const names = ['CORRETOR A', 'CORRETOR B', 'CORRETOR C'];
    for (let i = 0; i < 3; i++) {
      const v = G.vehicles.spawnTrafficCar(st.x + offsets[i][0], st.z + offsets[i][1], 0);
      v.type = 'esportivo';
      v.ai = { cp: 0, cruise: 15.5 + i * 0.6, name: names[i] };
      this._rivals.push(v);
    }
  }

  _raceUpdate(dt) {
    const G = this.G;
    const st = this._raceState;
    const playerVeh = G.player.inVehicle;
    // rivais seguem checkpoints
    for (const r of st.rivals) {
      const cp = st.cps[r.ai.cp];
      if (!cp) continue;
      const d = dist2D(r.pos.x, r.pos.z, cp.x, cp.z);
      if (d < 10) { r.ai.cp++; continue; }
      const want = Math.atan2(cp.x - r.pos.x, cp.z - r.pos.z);
      let err = (want - r.heading) % (Math.PI * 2);
      if (err > Math.PI) err -= Math.PI * 2;
      if (err < -Math.PI) err += Math.PI * 2;
      const throttle = Math.abs(err) > 1.2 ? 0.25 : 0.9;
      r.updatePhysics(dt, throttle, 0, clamp(err * 1.7, -1, 1), false);
    }
    // jogador passa por checkpoints (a pé também pode, mas será lento…)
    const cp = st.cps[st.next];
    const px = playerVeh ? playerVeh.pos.x : G.player.pos.x;
    const pz = playerVeh ? playerVeh.pos.z : G.player.pos.z;
    if (cp && dist2D(px, pz, cp.x, cp.z) < 11) {
      st.next++;
      G.audio.blip(990, .12, 'sine', .25);
      if (st.next >= st.cps.length) {
        // chegou?
        const rivalBest = Math.max(...st.rivals.map(r => r.ai.cp));
        if (st.next > rivalBest || (st.next === rivalBest && Math.random() < .5)) {
          G.hud.toast('VITÓRIA! Você venceu a corrida!', 'good');
          return true;
        }
        self.failReason = 'Você chegou depois dos corretores…';
        return 'fail';
      }
      G.hud.setObjective(`Checkpoint ${st.next + 1}/${st.cps.length}`);
    }
    // falha: rival terminou e jogador não
    for (const r of st.rivals)
      if (r.ai.cp >= st.cps.length && st.next < st.cps.length) {
        self.failReason = 'Os corretores venceram a corrida!';
        return 'fail';
      }
    return false;
  }

  _raceCleanup() {
    if (this._rivals) for (const r of this._rivals) { r.ai = null; G.vehicles.remove(r); }
    this._rivals = null;
    this._raceState = null;
  }

  // ============================================================
  // FLUXO DE MISSÃO
  // ============================================================
  startStory(i) {
    const G = this.G;
    const defs = this.storyDefs();
    if (i >= defs.length) return;
    const def = defs[i];
    this.active = { def, step: 0 };
    G.hud.missionIntro(def.title, def.brief);
    G.audio.uiOk();
    this._applyMarkers(def);
    this._startStep();
  }

  _startStep() {
    const G = this.G, a = this.active;
    const step = a.def.steps[a.step];
    G.hud.setObjective(step.text);
    this._stepT = 0;
    if (step.init) step.init();
    if (a.def.time && a.step === 0) { this._timeLeft = a.def.time; G.hud.timer(this._timeLeft); }
  }

  _applyMarkers(def) {
    const G = this.G;
    this.storyMarker.visible = false;
    if (def.markers) {
      this._dynMarkers = def.markers.map(m => this._makeMarker(m.x, m.z, 0xffd36e));
    }
  }

  _clearDynMarkers() {
    if (this._dynMarkers) for (const m of this._dynMarkers) m.removeFromParent();
    this._dynMarkers = null;
  }

  _nextStep() {
    const a = this.active;
    a.step++;
    if (a.step >= a.def.steps.length) this.complete();
    else this._startStep();
  }

  complete() {
    const G = this.G, a = this.active;
    const def = a.def;
    if (def.cleanup) def.cleanup();
    this._clearDynMarkers();
    G.player.money += def.reward;
    G.audio.jingle();
    G.hud.toast(`MISSÃO CONCLUÍDA! +${fmtMoney(def.reward)}`, 'money');
    G.hud.setObjective(null);
    G.hud.timer(null);
    G.hud.hint('');
    if (def.onDone) def.onDone();
    this.active = null;
    this.index++;
    this.storyDone = this.index;
    if (this.index >= this.storyDefs().length) {
      this.storyMarker.visible = false;
    } else {
      const next = this.storyDefs()[this.index];
      this.storyMarker.position.set(next.startPos.x, 0, next.startPos.z);
      this.storyMarker.visible = true;
    }
    G.save.save();
  }

  fail(reason) {
    const G = this.G, a = this.active;
    if (!a) return;
    if (a.def.cleanup) a.def.cleanup();
    this._clearDynMarkers();
    G.audio.fail();
    G.hud.toast(reason || 'MISSÃO FALHOU.', 'bad');
    G.hud.setObjective(null);
    G.hud.timer(null);
    G.hud.hint('');
    this.active = null;
    if (this._missionVehicle) { this._missionVehicle = null; }
    this.failReason = null;
    // reativa marcador da história
    const def = this.storyDefs()[this.index];
    if (def) {
      this.storyMarker.position.set(def.markers ? def.markers[0].x : G.city.locations.tower.x, 0, def.markers ? def.markers[0].z : G.city.locations.tower.z);
      this.storyMarker.visible = true;
    }
  }

  // ============================================================
  // ATIVIDADES SECUNDÁRIAS
  // ============================================================
  startTaxi() {
    const G = this.G;
    if (this.active) { G.hud.toast('Termine a missão atual primeiro.', 'bad'); return; }
    const from = node(randInt(1, NB - 1), randInt(1, NB - 1));
    const to = node(randInt(1, NB - 1), randInt(1, NB - 1));
    this.taxi = { from, to, phase: 0 };
    this._taxiMark = this._makeMarker(from.x, from.z, 0x7dffb0);
    G.hud.missionIntro('CORRIDA DE TÁXI', 'Pegue a passageira no marcador verde e leve ao destino.');
    G.hud.setObjective('Busque a passageira');
  }

  updateTaxi(dt) {
    const G = this.G, t = this.taxi;
    if (!t) return;
    const v = G.player.inVehicle;
    if (!v) return;
    if (t.phase === 0) {
      if (dist2D(v.pos.x, v.pos.z, t.from.x, t.from.z) < 8 && Math.abs(v.speed) < 2) {
        t.phase = 1;
        this._taxiMark.removeFromParent();
        this._taxiMark = this._makeMarker(t.to.x, t.to.z, 0x7dffb0);
        G.hud.setObjective('Leve a passageira ao destino');
        G.hud.dialog('PASSAGEIRA', 'Oi! Corre, que eu já tô atrasada!');
      }
    } else {
      if (dist2D(v.pos.x, v.pos.z, t.to.x, t.to.z) < 8 && Math.abs(v.speed) < 2) {
        const fare = Math.round(80 + rand(0, 60));
        G.player.money += fare;
        this.taxiFares++;
        G.audio.cash();
        G.hud.toast(`Passageira satisfeita: +${fmtMoney(fare)}`, 'money');
        this._taxiMark?.removeFromParent();
        this.taxi = null;
        G.hud.setObjective(null);
        G.save.save();
      }
    }
  }

  startRace() {
    const G = this.G;
    if (this.active) { G.hud.toast('Termine a missão atual primeiro.', 'bad'); return; }
    const cps = [node(11, 0), node(6, 0), node(2, 1), node(1, 5), node(1, 9), node(4, 12), node(9, 13), node(11, 11)];
    this.sideRace = { cps, next: 0, target: 95 };
    this._raceMark = this._makeMarker(cps[0].x, cps[0].z, 0xff5aa0);
    G.hud.missionIntro('CIRCUITO DA ORLA', 'Corrida contra o relógio: 8 checkpoints em 95 segundos.');
    G.hud.setObjective('Passe no marcador rosa');
    this._raceLeft = 95;
    G.hud.timer(95);
  }

  updateSideRace(dt) {
    const G = this.G, r = this.sideRace;
    if (!r) return;
    this._raceLeft -= dt;
    G.hud.timer(this._raceLeft);
    if (this._raceLeft <= 0) {
      G.audio.fail();
      G.hud.toast('Tempo esgotado! Circuito perdido.', 'bad');
      this._raceMark?.removeFromParent();
      this.sideRace = null;
      G.hud.timer(null);
      G.hud.setObjective(null);
      return;
    }
    const v = G.player.inVehicle;
    const px = v ? v.pos.x : G.player.pos.x;
    const pz = v ? v.pos.z : G.player.pos.z;
    const cp = r.cps[r.next];
    if (dist2D(px, pz, cp.x, cp.z) < 11) {
      r.next++;
      G.audio.blip(990, .12, 'sine', .25);
      this._raceMark.removeFromParent();
      if (r.next >= r.cps.length) {
        G.player.money += 400;
        this.racesWon++;
        G.audio.jingle();
        G.hud.toast(`CIRCUITO CONCLUÍDO! +${fmtMoney(400)}`, 'money');
        G.hud.timer(null);
        G.hud.setObjective(null);
        this.sideRace = null;
        G.save.save();
        return;
      }
      this._raceMark = this._makeMarker(r.cps[r.next].x, r.cps[r.next].z, 0xff5aa0);
      G.hud.setObjective(`Checkpoint ${r.next + 1}/${r.cps.length}`);
    }
  }

  // ---------- interações de mundo ----------
  checkInteractions(dt) {
    const G = this.G, pp = G.player.pos;

    // vinis
    this.vinylMeshes.forEach((m, i) => {
      m.visible = !this.vinyls.has(i);
      m.rotation.y += dt * 1.4;
      if (!m.visible) return;
      const d = dist2D(pp.x, pp.z, m.position.x, m.position.z);
      if (d < 1.6) {
        this.vinyls.add(i);
        G.player.money += 50;
        G.audio.blip(1320, .3, 'sine', .25);
        const total = this.vinyls.size;
        G.hud.toast(`VINIL ENCONTRADO (${total}/15)! +$ 50`, 'money');
        if (this.vinyls.size === 15) {
          G.player.money += 1000;
          G.hud.toast('COLEÇÃO COMPLETA! DJ LENDA! +$ 1.000', 'good');
          G.audio.jingle();
        }
        G.save.save();
      }
    });

    // marcador da história
    if (!this.active && this.index < this.storyDefs().length) {
      const def = this.storyDefs()[this.index];
      this.storyMarker.rotation.y += dt;
      const d = dist2D(pp.x, pp.z, this.storyMarker.position.x, this.storyMarker.position.z);
      if (d < 6) {
        G.hud.hint('Pressione <b>E</b> para iniciar: ' + def.title);
        if (G.input.hit('enter')) this.startStory(this.index);
      }
    } else if (this.active) {
      this._dynMarkers?.forEach(m => m.rotation.y += dt);
    }

    // táxi
    this.taxiMarker.rotation.y += dt * 0.7;
    if (!this.taxi && !this.active) {
      const d = dist2D(pp.x, pp.z, this.taxiMarker.position.x, this.taxiMarker.position.z);
      if (d < 6) {
        G.hud.hint('Pressione <b>E</b> para uma corrida de TÁXI (precisa de um carro)');
        if (G.input.hit('enter')) this.startTaxi();
      }
    }
    this.updateTaxi(dt);

    // corrida secundária
    this.raceMarker.rotation.y += dt * 0.7;
    if (!this.sideRace && !this.active) {
      const d = dist2D(pp.x, pp.z, this.raceMarker.position.x, this.raceMarker.position.z);
      if (d < 6) {
        G.hud.hint('Pressione <b>E</b> para o CIRCUITO DA ORLA (contra o relógio)');
        if (G.input.hit('enter')) this.startRace();
      }
    }
    this.updateSideRace(dt);

    // pay-n-spray (de carro)
    const s = G.city.locations.spray;
    const v = G.player.inVehicle;
    if (v && dist2D(v.pos.x, v.pos.z, s.x, s.z) < 7 && Math.abs(v.speed) < 2) {
      G.hud.hint('<b>PAY-N-SPRAY</b> — E: consertar e limpar a barra por $ 100');
      if (G.input.hit('enter')) {
        if (G.player.money >= 100) {
          G.player.money -= 100;
          v.repair();
          G.police.clearWanted();
          G.audio.cash();
          G.hud.toast('Carro novinho e polícia enganada!', 'good');
        } else G.hud.toast('Sem grana pro spray, chefe.', 'bad');
      }
    }
    // loja de carros
    const dl = G.city.locations.dealer;
    if (v && v.forSale && dist2D(v.pos.x, v.pos.z, dl.x, dl.z) < 12) {
      G.hud.hint(`<b>LOJA DE CARROS</b> — E: comprar por ${fmtMoney(v.forSale)}`);
      if (G.input.hit('enter')) G.vehicles.buyPlayerCar({ veh: v, price: v.forSale });
    }

    // timer da missão
    if (this.active && this.active.def.time && this.active.step < this.active.def.steps.length) {
      this._timeLeft -= dt;
      if (this.active.step === 0) G.hud.timer(this._timeLeft);
      if (this._timeLeft <= 0) {
        this.fail('Tempo esgotado!');
      }
    }
  }

  _endingScreen() {
    const G = this.G;
    G.setState('ended', 'BAÍA 84 LIVRE', 'A verdade foi ao ar. O prefeito caiu, a VERO FM virou oficial e você virou lenda urbana. A cidade continua sua — explore, corra, colecione os 15 vinis.');
  }

  // ---------- loop principal de missão ----------
  update(dt) {
    if (!this.active) return;
    const a = this.active;
    const step = a.def.steps[a.step];
    const res = step.update(dt);
    if (res === true) this._nextStep();
    else if (res === 'fail' || this.failReason) {
      const r = this.failReason;
      this.failReason = null;
      this.fail(r);
    }
  }

  // ---------- save/load ----------
  serialize() {
    return {
      index: this.index, vinyls: [...this.vinyls],
      taxiFares: this.taxiFares, racesWon: this.racesWon,
    };
  }
  deserialize(d) {
    if (!d) return;
    this.index = d.index || 0;
    this.vinyls = new Set(d.vinyls || []);
    this.taxiFares = d.taxiFares || 0;
    this.racesWon = d.racesWon || 0;
    // reposiciona marcador da história
    const def = this.storyDefs()[this.index];
    if (def) {
      this.storyMarker.position.set(def.startPos.x, 0, def.startPos.z);
      this.storyMarker.visible = true;
    }
  }
}
