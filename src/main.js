// ============================================================
// BAÍA 84 — main.js
// Orquestração: boot, estados de jogo, loop principal,
// qualidade gráfica, interações do jogador e respawn.
// ============================================================
import * as THREE from 'three';
import { Input } from './input.js';
import { AudioSys } from './audio.js';
import { City, T, R, P } from './city.js';
import { Player, ChaseCam } from './player.js';
import { Vehicles } from './vehicles.js';
import { Traffic } from './traffic.js';
import { Peds } from './peds.js';
import { Police } from './police.js';
import { Missions } from './missions.js';
import { HUD } from './hud.js';
import { Sky } from './sky.js';
import { Particles } from './particles.js';
import { SaveSystem } from './save.js';
import { clamp, lerp, dist2D, fmtMoney } from './utils.js';

const $ = id => document.getElementById(id);
const HOSPITAL = { x: R(4) + 30, z: R(4) + 30 };

// ============================================================
class Game {
  constructor() {
    // ---------- settings ----------
    this.settings = {
      quality: 'med', drawdist: 400, volume: 70, music: 60, sens: 5, invertY: false,
    };
    this.save = new SaveSystem(this);
    const saved = this.save.loadSettings();
    if (saved) Object.assign(this.settings, saved);

    // ---------- renderer / cena ----------
    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.domElement.id = 'game';
    $('app').prepend(renderer.domElement);
    renderer.setSize(innerWidth, innerHeight);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer = renderer;

    const scene = new THREE.Scene();
    this.scene = scene;
    scene.fog = new THREE.Fog(0xbfdcf0, 150, 420);
    this.camera = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, 0.1, 2000);
    this.camera.position.set(T / 2, 50, T / 2 + 80);

    // ---------- luzes ----------
    this.hemi = new THREE.HemisphereLight(0xbfdcf0, 0x4a4438, 0.55);
    scene.add(this.hemi);
    this.sun = new THREE.DirectionalLight(0xfff2c9, 1.2);
    this.sun.castShadow = true;
    const sc = this.sun.shadow.camera;
    sc.left = -100; sc.right = 100; sc.top = 100; sc.bottom = -100;
    sc.near = 150; sc.far = 700;
    this.sun.shadow.mapSize.set(1024, 1024);
    this.sun.shadow.bias = -0.00005;
    this.sun.shadow.normalBias = 2.2;
    scene.add(this.sun, this.sun.target);

    // ---------- sistemas ----------
    this.input = new Input(renderer.domElement, this.settings);
    this.audio = new AudioSys(this.settings);
    this.sky = new Sky(scene);
    this.city = new City(scene, 84);
    this.camCtl = new ChaseCam(this.camera);
    this.particles = new Particles(scene);
    this.godmode = false;
    this.state = 'loading';

    // ---------- perf ----------
    this.fpsAcc = 0; this.fpsN = 0; this.fps = 60;
    this._autoQltyT = 0;
    this.perfEl = document.createElement('div');
    this.perfEl.id = 'perf';
    this.perfEl.style.display = 'none';
    $('app').appendChild(this.perfEl);

    window.addEventListener('resize', () => {
      renderer.setSize(innerWidth, innerHeight);
      this.camera.aspect = innerWidth / innerHeight;
      this.camera.updateProjectionMatrix();
    });

    // clique inicial libera o áudio
    window.addEventListener('pointerdown', () => this.audio.unlock(), { once: false });

    this._wireMenus();
  }

  // ============================================================
  // BOOT
  // ============================================================
  async boot() {
    const fill = $('load-fill'), status = $('load-status');
    await this.city.build((p, msg) => {
      fill.style.width = p + '%';
      status.textContent = msg;
    });

    this.player = new Player(this);
    this.vehicles = new Vehicles(this);
    this.traffic = new Traffic(this);
    this.peds = new Peds(this);
    this.police = new Police(this);
    this.hud = new HUD(this);
    this.missions = new Missions(this);
    this.vehicles.spawnParked();

    // posição inicial do jogador (aparece no menu já posicionado)
    const sh = this.city.locations.safehouse;
    this.player.spawn(sh.x, sh.z + 6);
    this.camCtl.yaw = Math.PI;

    this.applyQuality();
    this._wireSettingsUI();

    // spawn inicial de tráfego/pedestres para o fundo do menu
    this.traffic.manage();
    this.peds.manage();

    setTimeout(() => {
      $('loading').classList.add('hidden');
      $('menu').classList.remove('hidden');
      this.state = 'menu';
      $('btn-continue').disabled = !this.save.hasSave();
    }, 350);
  }

  // ============================================================
  // ESTADOS
  // ============================================================
  setState(s, big, sub) {
    this.state = s;
    if (s === 'playing') { $('menu').classList.add('hidden'); this.hud.show(true); }
    if (s === 'paused') $('pause').classList.remove('hidden');
    else $('pause').classList.add('hidden');
    if (big !== undefined) this.hud.showState(s === 'dead' ? 'death' : s === 'busted' ? 'busted' : '', big, sub);
  }

  pause() {
    if (this.state !== 'playing') return;
    this.setState('paused');
    this.audio.horn(false);
    this.input.releaseLock();
  }
  resume() {
    $('pause').classList.add('hidden');
    this.state = 'playing';
    this.audio.unlock();
    this.input.requestLock();
  }

  startNew() {
    this.player.money = 250;
    this.missions.deserialize({ index: 0 });
    const sh = this.city.locations.safehouse;
    this.player.spawn(sh.x, sh.z + 6);
    this.beginPlay();
    this.hud.dialog('VERO FM 99.1', '…ouvidores de toda a Baía 84, boas noites! Temos um novato na cidade…');
    setTimeout(() => this.hud.toast('Use <b>WASD</b> para andar, <b>Shift</b> para correr. Clique para travar a câmera no mouse.', 'good'), 2500);
    setTimeout(() => this.hud.toast('Aperte <b>Tab</b> para o mapa, <b>E</b> para entrar em carros.', 'good'), 9000);
    setTimeout(() => this.hud.toast('Siga o marcador amarelo para começar a história da VERO FM.', 'good'), 16000);
  }

  startContinue() {
    const d = this.save.load();
    if (!d) { this.startNew(); return; }
    this.player.money = d.money ?? 250;
    this.missions.deserialize(d.missions || {});
    this.player.spawn(d.px ?? this.city.locations.safehouse.x, d.pz ?? this.city.locations.safehouse.z + 6);
    this.sky.time = d.time ?? this.sky.time;
    this.beginPlay();
    this.hud.toast('Jogo carregado. Bem-vindo de volta, Farol!', 'good');
  }

  beginPlay() {
    $('menu').classList.add('hidden');
    ['controls', 'settings', 'credits'].forEach(id => $(id).classList.add('hidden'));
    this.hud.show(true);
    this.state = 'playing';
    this.hud.hideState();
    this.audio.unlock();
    this._hornWas = false;
    this._autosaveT = 40;
    // pré-popula tráfego e pedestres
    for (let i = 0; i < 6; i++) { this.traffic.manage(); this.peds.manage(); }
  }

  quitToMenu() {
    $('pause').classList.add('hidden');
    this.hud.show(false);
    this.police.clearWanted();
    this.missions.fail('Missão abandonada.');
    $('menu').classList.remove('hidden');
    this.state = 'menu';
    $('btn-continue').disabled = !this.save.hasSave();
    this.save.save();
  }

  // ============================================================
  // EVENTOS DE JOGO
  // ============================================================
  onPlayerDeath() {
    if (this.state !== 'playing') return;
    this.audio.fail();
    this.setState('dead', 'PERDEU TUDO!', 'O Farol apagou… Hospital Santa Maré: −$ 100');
    if (this.missions.active) setTimeout(() => this.missions.fail('Você não resistiu durante a missão.'), 100);
    setTimeout(() => {
      const fine = Math.min(100, this.player.money);
      this.player.money -= fine;
      this.exitVehicleState();
      this.police.clearWanted();
      this.player.spawn(HOSPITAL.x, HOSPITAL.z);
      this.hud.hideState();
      this.state = 'playing';
      this.hud.toast('De volta ao pé. Cuide-se, Farol.', 'bad');
    }, 3400);
  }

  onPlayerBusted() {
    if (this.state !== 'playing') return;
    this.audio.fail();
    this.setState('busted', 'DETIDO!', 'A polícia confiscou parte do seu dinheiro…');
    if (this.missions.active) setTimeout(() => this.missions.fail('Você foi preso durante a missão.'), 100);
    setTimeout(() => {
      const fine = Math.max(50, Math.floor(this.player.money * 0.12));
      this.player.money = Math.max(0, this.player.money - fine);
      this.exitVehicleState();
      this.police.clearWanted();
      const ps = this.city.locations.police;
      this.player.spawn(ps.x, ps.z);
      this.hud.hideState();
      this.state = 'playing';
      this.hud.toast(`Liberado com uma multa de ${fmtMoney(fine)}.`, 'bad');
    }, 3400);
  }

  exitVehicleState() {
    if (this.player.inVehicle) {
      this.player.inVehicle.driver = null;
      this.player.inVehicle.sleeping = true;
      this.player.inVehicle = null;
      this.player.mesh.visible = true;
      this.camCtl.mode = 'foot';
      this.audio.engineStop();
      this.hud.showVehicleUI(false);
    }
  }

  onPlayerCrash(impact) {
    if (impact > 11) this.player.damage((impact - 10) * 1.4);
  }

  // ============================================================
  // LOOP
  // ============================================================
  animate() {
    requestAnimationFrame(() => this.animate());
    const t0 = performance.now();
    const dt = Math.min(0.05, (t0 - (this._lastT || t0)) / 1000);
    this._lastT = t0;

    // fps
    this.fpsAcc += dt; this.fpsN++;
    if (this.fpsAcc > 0.5) {
      this.fps = this.fpsN / this.fpsAcc;
      this.fpsAcc = 0; this.fpsN = 0;
      if (this.perfEl.style.display !== 'none')
        this.perfEl.textContent = `${this.fps.toFixed(0)} FPS · ${this.renderer.info.render.calls} draws · ${this.state}`;
    }

    if (this.state === 'loading') return;

    // ---------- input global ----------
    if (this.input.hit('pause')) {
      if (this.state === 'playing') this.pause();
      else if (this.state === 'paused') this.resume();
      else if (this.state === 'map') this.hud.toggleBigMap(false), this.state = 'playing';
    }
    if (this.input.hit('perf')) {
      this.perfEl.style.display = this.perfEl.style.display === 'none' ? 'block' : 'none';
    }

    const playing = this.state === 'playing';
    const simulate = playing || this.state === 'dead' || this.state === 'busted' || this.state === 'ended';

    if (this.state === 'menu') {
      this.menuUpdate(dt);
    } else if (simulate) {
      this.updateWorld(dt);
    } else if (this.state === 'map') {
      // mapa aberto: mundo congelado
    }

    // clique para travar mouse durante o jogo
    const catcher = $('click-catcher');
    const needLock = playing && !this.input.mouse.locked;
    catcher.classList.toggle('hidden', !needLock);

    this.renderer.render(this.scene, this.camera);
    this.input.endFrame();
  }

  // ---------- câmera do menu (órbita cinematográfica) ----------
  menuUpdate(dt) {
    this._menuT = (this._menuT || 0) + dt;
    const a = this._menuT * 0.05;
    const cx = T / 2 + Math.cos(a) * 260, cz = T / 2 + Math.sin(a) * 260;
    this.camera.position.set(cx, 120, cz);
    this.camera.lookAt(T / 2, 20, T / 2);
    this.sky.update(dt, this.sun, this.hemi, this.scene.fog, this.camera.position);
    this.city.update(dt, this.sky.nightFactor, this.player.pos, this.sky.hours);
    this.particles.update(dt);
  }

  // ============================================================
  // MUNDO
  // ============================================================
  updateWorld(dt) {
    const p = this.player, input = this.input;
    const playing = this.state === 'playing';

    // ---------- interações de tecla ----------
    if (playing) {
      // entrar/sair
      if (input.hit('enter')) {
        if (p.inVehicle) this.vehicles.exit(p);
        else this.vehicles.tryEnter(p);
      }
      // buzina
      const hornNow = p.inVehicle && input.down('horn');
      if (hornNow !== this._hornWas) { this.audio.horn(hornNow); this._hornWas = hornNow; }
      // rádio
      if (p.inVehicle && input.hit('radio')) {
        this.audio.cycleStation();
        this.hud.updateRadio();
      }
      // desempilhar
      if (p.inVehicle && input.hit('flip')) this.unflip(p.inVehicle);
      // mapa
      if (input.hit('map')) {
        this.hud.toggleBigMap(true);
        this.state = 'map';
        this.input.releaseLock();
      }
    } else if (this.state === 'ended' && (input.hit('enter') || input.hit('map'))) {
      this.hud.hideState();
      this.state = 'playing';
    } else if (this.state === 'map' && input.hit('map')) {
      this.hud.toggleBigMap(false);
      this.state = 'playing';
      this.input.requestLock();
    }

    // ---------- jogador ----------
    p.update(dt);

    // carro do jogador
    if (p.inVehicle) {
      const v = p.inVehicle;
      const throttle = input.down('fwd') ? 1 : 0;
      const brake = input.down('back') ? 1 : 0;
      const steer = (input.down('left') ? -1 : 0) + (input.down('right') ? 1 : 0);
      const hb = input.down('handbrake');
      v.updatePhysics(dt, throttle, brake, steer, hb);
      this.audio.engineUpdate(v.speed01, throttle);
      // fumaça de drift
      if (hb && Math.abs(v.speed) > 7) {
        const f = v.forward;
        this.particles.smoke(v.pos.x - f.x * v.spec.len * .45, 0.4, v.pos.z - f.z * v.spec.len * .45);
      }
      // atropelamento do próprio jogador fora do carro (verificado em Peds)
    } else {
      // jogador a pé pode ser atropelado
      for (const v of this.vehicles.list) {
        const sp = Math.abs(v.speed);
        if (sp < 5) continue;
        if (dist2D(p.pos.x, p.pos.z, v.pos.x, v.pos.z) < v.spec.r + 0.5) {
          p.damage(sp * 2.6);
          p.knockT = 1.4;
          p.pos.x += v.vel.x * 0.12; p.pos.z += v.vel.z * 0.12;
          this.audio.crash(0.7);
          break;
        }
      }
    }

    // ---------- sistemas ----------
    this.traffic.update(dt);
    this.peds.update(dt);
    this.police.update(dt);
    this.missions.update(dt);
    if (playing) this.missions.checkInteractions(dt);
    this.vehicles.update(dt);
    this.particles.update(dt);

    // ---------- mundo visual ----------
    this.sky.update(dt, this.sun, this.hemi, this.scene.fog, this.camera.position);
    this.city.update(dt, this.sky.nightFactor, p.pos, this.sky.hours);
    this.applySunShadow();

    // ---------- câmera ----------
    const camTarget = p.inVehicle ? p.inVehicle.pos : p.pos;
    const camYaw = p.inVehicle ? p.inVehicle.heading : p.heading;
    const spd01 = p.inVehicle ? p.inVehicle.speed01 : 0;
    this.camCtl.update(dt, camTarget, camYaw, spd01, this.input, this.settings);

    // ---------- HUD ----------
    if (playing || this.state === 'dead' || this.state === 'busted') this.hud.update();

    // ---------- autosave ----------
    if (playing) {
      this._autosaveT -= dt;
      if (this._autosaveT <= 0) { this._autosaveT = 45; this.save.save(); }
      // qualidade adaptativa
      this._autoQltyT += dt;
      if (this._autoQltyT > 5) {
        this._autoQltyT = 0;
        const pr = this.renderer.getPixelRatio();
        if (this.fps < 36 && pr > 0.75) {
          this.renderer.setPixelRatio(Math.max(0.75, pr - 0.2));
          if (!this._warnedQ) { this._warnedQ = true; this.hud.toast('Ajustando resolução automaticamente para manter a fluidez…', 'good'); }
        }
      }
    }
  }

  applySunShadow() {
    const p = this.player.pos;
    const d = this.sky.uniforms.sunDir.value;
    this.sun.position.set(p.x + d.x * 400, Math.max(d.y, 0.12) * 400 + 40, p.z + d.z * 400);
    this.sun.target.position.set(p.x, 0, p.z);
    this.sun.target.updateMatrixWorld();
    this.sun.castShadow = this.settings.quality !== 'low' && d.y > 0.03;
  }

  unflip(v) {
    // reposiciona no centro da faixa mais próxima, mantendo o sentido
    const i = clamp(Math.round((v.pos.x - 8) / P), 0, 14);
    const j = clamp(Math.round((v.pos.z - 8) / P), 0, 14);
    const dv = Math.abs(v.pos.x - R(i)), dh = Math.abs(v.pos.z - R(j));
    if (dv < dh) {
      // rua vertical: alinha heading ao eixo z (mantém sentido)
      const fz = Math.cos(v.heading) >= 0 ? 1 : -1;
      v.heading = fz > 0 ? 0 : Math.PI;
      v.pos.x = R(i) - fz * 3.6; // lado direito da via
    } else {
      // rua horizontal: alinha ao eixo x
      const fx = Math.sin(v.heading) >= 0 ? 1 : -1;
      v.heading = fx > 0 ? Math.PI / 2 : -Math.PI / 2;
      v.pos.z = R(j) + fx * 3.6;
    }
    v.vel.set(0, 0, 0);
    this.particles.sparks(v.pos.x, 1, v.pos.z, 3);
  }

  // ============================================================
  // QUALIDADE E MENUS
  // ============================================================
  applyQuality() {
    const q = this.settings.quality;
    const dpr = window.devicePixelRatio || 1;
    this.renderer.setPixelRatio(q === 'low' ? Math.min(dpr, 0.85) : q === 'med' ? Math.min(dpr, 1.25) : Math.min(dpr, 2));
    this.renderer.shadowMap.enabled = q !== 'low';
    if (this.sun.shadow.map) { this.sun.shadow.map.dispose(); this.sun.shadow.map = null; }
    this.sun.shadow.mapSize.set(q === 'high' ? 2048 : 1024, q === 'high' ? 2048 : 1024);
    const dd = this.settings.drawdist;
    this.scene.fog.near = dd * 0.45;
    this.scene.fog.far = dd;
    this.camera.far = dd + 900;
    this.camera.updateProjectionMatrix();
    this.save.saveSettings(this.settings);
  }

  _wireSettingsUI() {
    const s = this.settings;
    $('set-quality').value = s.quality;
    $('set-drawdist').value = s.drawdist;
    $('set-volume').value = s.volume;
    $('set-music').value = s.music;
    $('set-sens').value = s.sens;
    $('set-inverty').checked = s.invertY;
    $('set-quality').addEventListener('change', e => { s.quality = e.target.value; this.applyQuality(); });
    $('set-drawdist').addEventListener('input', e => { s.drawdist = +e.target.value; this.applyQuality(); });
    $('set-volume').addEventListener('input', e => { s.volume = +e.target.value; this.audio.applySettings(); this.save.saveSettings(s); });
    $('set-music').addEventListener('input', e => { s.music = +e.target.value; this.audio.applySettings(); this.save.saveSettings(s); });
    $('set-sens').addEventListener('input', e => { s.sens = +e.target.value; this.save.saveSettings(s); });
    $('set-inverty').addEventListener('change', e => { s.invertY = e.target.checked; this.save.saveSettings(s); });
  }

  _wireMenus() {
    const showPanel = (id) => { $(id).classList.remove('hidden'); };
    const hideAllPanels = () => ['controls', 'settings', 'credits'].forEach(i => $(i).classList.add('hidden'));

    $('btn-new').addEventListener('click', () => { this.audio.unlock(); this.audio.uiOk(); this.startNew(); });
    $('btn-continue').addEventListener('click', () => { this.audio.unlock(); this.audio.uiOk(); this.startContinue(); });

    const openFrom = (panel, from) => {
      hideAllPanels(); showPanel(panel);
      panel._from = from;
    };
    $('btn-controls').addEventListener('click', () => openFrom($('controls'), 'menu'));
    $('btn-settings').addEventListener('click', () => openFrom($('settings'), 'menu'));
    $('btn-credits').addEventListener('click', () => openFrom($('credits'), 'menu'));
    $('btn-p-controls').addEventListener('click', () => openFrom($('controls'), 'pause'));
    $('btn-p-settings').addEventListener('click', () => openFrom($('settings'), 'pause'));

    document.querySelectorAll('[data-back]').forEach(b => b.addEventListener('click', e => {
      const panel = e.target.closest('.panel-screen');
      if (panel) {
        panel.classList.add('hidden');
        if (panel.id === 'settings') this.applyQuality();
      }
      this.audio.uiBack();
    }));

    $('btn-resume').addEventListener('click', () => { this.audio.uiOk(); this.resume(); });
    $('btn-save').addEventListener('click', () => {
      if (this.save.save()) { this.hud.toast('Jogo salvo!', 'good'); this.audio.cash(); }
      else this.hud.toast('Não foi possível salvar.', 'bad');
    });
    $('btn-quit').addEventListener('click', () => { this.audio.uiBack(); this.quitToMenu(); });

    // clique no pano de fundo do jogo = travar mouse
    this.renderer.domElement.addEventListener('click', () => {
      if (this.state === 'playing') this.input.requestLock();
    });
    $('click-catcher').addEventListener('click', () => {
      if (this.state === 'playing') this.input.requestLock();
    });

    // pointer lock perdido durante o jogo → pausa
    this.input.onUnlock = () => {
      if (this.state === 'playing') this.pause();
    };
  }
}

// ============================================================
const G = new Game();
window.BAIA84 = G; // para depuração
G.boot().then(() => G.animate());
