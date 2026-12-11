// ============================================================
// BAÍA 84 — hud.js
// HUD, minimapa rotativo, mapa grande, avisos e diálogos.
// ============================================================
import { clamp, fmtMoney, fmtTime } from './utils.js';
import { T } from './city.js';

const $ = id => document.getElementById(id);

export class HUD {
  constructor(G) {
    this.G = G;
    this.el = {
      hud: $('hud'), money: $('hud-money'), stars: $('hud-stars'),
      health: $('hud-healthfill'), clock: $('hud-clock'), place: $('hud-place'),
      speed: $('hud-speed'), speedVal: $('speed-val'), carName: $('car-name'),
      radio: $('hud-radio'), mission: $('hud-mission'), mTitle: $('mission-title'), mObj: $('mission-obj'),
      timer: $('hud-timer'), hint: $('hud-hint'), toasts: $('hud-toasts'),
      minimap: $('minimap'), bigmap: $('bigmap'), bigmapCanvas: $('bigmap-canvas'),
      overlay: $('state-overlay'), stateText: $('state-text'), stateSub: $('state-sub'),
      mi: $('mission-intro'), miTitle: $('mi-title'), miBrief: $('mi-brief'),
      dialog: $('dialog'), dlgWho: $('dlg-who'), dlgText: $('dlg-text'),
      vignette: $('dmg-vignette'),
    };
    this._lastMoney = -1; this._lastHealth = -1; this._lastStars = -1;
    this._mapOpen = false;
  }

  show(on) { this.el.hud.classList.toggle('hidden', !on); }

  toast(msg, cls = '') {
    const div = document.createElement('div');
    div.className = 'toast ' + cls;
    div.innerHTML = msg;
    this.el.toasts.appendChild(div);
    setTimeout(() => { div.style.opacity = '0'; div.style.transition = 'opacity .4s'; }, 3600);
    setTimeout(() => div.remove(), 4100);
    while (this.el.toasts.children.length > 4) this.el.toasts.firstChild.remove();
  }

  hint(html) {
    this.el.hint.classList.toggle('hidden', !html);
    if (html) this.el.hint.innerHTML = html;
  }

  dialog(who, text) {
    this.el.dlgWho.textContent = who;
    this.el.dlgText.textContent = text;
    this.el.dialog.classList.remove('hidden');
    clearTimeout(this._dlgT);
    this._dlgT = setTimeout(() => this.el.dialog.classList.add('hidden'), 5500);
  }

  missionIntro(title, brief) {
    this.el.miTitle.textContent = title;
    this.el.miBrief.textContent = brief;
    this.el.mi.classList.remove('hidden');
    clearTimeout(this._miT);
    this._miT = setTimeout(() => this.el.mi.classList.add('hidden'), 5000);
  }

  setObjective(text) {
    this.el.mission.classList.toggle('hidden', !text);
    if (text) {
      const G = this.G;
      this.el.mObj.textContent = text;
      this.el.mTitle.textContent = G.missions.active ? G.missions.active.def.title : 'ATIVIDADE';
    }
  }

  timer(sec) {
    if (sec === null || sec === undefined) { this.el.timer.classList.add('hidden'); return; }
    this.el.timer.classList.remove('hidden');
    this.el.timer.textContent = fmtTime(sec);
  }

  updateStars() {
    const w = this.G.police.wanted;
    if (w === this._lastStars) return;
    this._lastStars = w;
    let s = '';
    for (let i = 0; i < 5; i++) s += `<span class="${i < w ? '' : 'off'}">★</span>`;
    this.el.stars.innerHTML = s;
  }

  hitFlash() {
    const v = this.el.vignette;
    v.classList.add('hit');
    setTimeout(() => v.classList.remove('hit'), 300);
  }

  showVehicleUI(on, name) {
    this.el.speed.classList.toggle('hidden', !on);
    this.el.radio.classList.toggle('hidden', !on);
    if (on) { this.el.carName.textContent = name; this.updateRadio(); }
  }

  updateRadio() {
    this.el.radio.textContent = '📻 ' + this.G.audio.stationName();
  }

  // ============================================================
  // MINIMAPA (rotativo, estilo GTA)
  // ============================================================
  drawMinimap() {
    const G = this.G, city = G.city;
    const ctx = this.el.minimap.getContext('2d');
    const W = 240, cx = W / 2;
    const zoom = 1.15;                    // escala px/m
    const pp = G.player.pos;
    const heading = G.player.inVehicle ? G.player.inVehicle.heading : G.player.heading;
    const map = city.mapImage, k = city.mapScale, off = city.mapOffset;

    ctx.clearRect(0, 0, W, W);
    ctx.save();
    ctx.beginPath(); ctx.arc(cx, cx, cx - 2, 0, Math.PI * 2); ctx.clip();
    ctx.fillStyle = '#1d2733'; ctx.fillRect(0, 0, W, W);
    ctx.translate(cx, cx);
    ctx.rotate(-heading);

    // desenhar mapa: converter metros→px do minimapa (zoom) e→px do mapa original (k)
    const worldToMap = m => (m + off) * k;
    // mapa inteiro escalado: px_no_minimapa = metro * zoom
    const mw = (T + 130 * 2) * k;
    const s = zoom / k;
    ctx.drawImage(map,
      -worldToMap(pp.x) * s, -worldToMap(pp.z) * s,
      mw * s, mw * s);
    ctx.restore();
    ctx.save();
    ctx.translate(cx, cx);
    ctx.rotate(-heading);

    // ---------- blips ----------
    const blip = (x, z, color, r = 4, clampEdge = true) => {
      const dx = (x - pp.x) * zoom, dz = (z - pp.z) * zoom;
      const d = Math.hypot(dx, dz);
      let bx = dx, bz = dz;
      if (clampEdge && d > cx - 12) { bx = dx / d * (cx - 12); bz = dz / d * (cx - 12); }
      else if (!clampEdge && d > cx) return;
      ctx.fillStyle = color;
      ctx.strokeStyle = '#0009'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(bx, bz, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    };

    const M = G.missions;
    // marcadores fixos
    if (M.storyMarker?.visible) blip(M.storyMarker.position.x, M.storyMarker.position.z, '#ffd36e', 5);
    blip(city.locations.taxiHub.x, city.locations.taxiHub.z, '#7dffb0', 4, false);
    blip(M.raceMarker.position.x, M.raceMarker.position.z, '#ff5aa0', 4, false);
    blip(city.locations.spray.x, city.locations.spray.z, '#8fd8ff', 4, false);
    blip(city.locations.dealer.x, city.locations.dealer.z, '#c69fff', 4, false);
    // alvo da missão ativa
    if (M.active && M._dynMarkers) for (const m of M._dynMarkers)
      blip(m.position.x, m.position.z, '#ffd36e', 5);
    if (M.taxi) blip(M.taxi.phase === 0 ? M.taxi.from.x : M.taxi.to.x, M.taxi.phase === 0 ? M.taxi.from.z : M.taxi.to.z, '#7dffb0', 5);
    if (M.sideRace) blip(M._raceMark.position.x, M._raceMark.position.z, '#ff5aa0', 5);
    // polícia
    for (const c of G.police.cops) blip(c.pos.x, c.pos.z, '#ff4d4d', 4);

    ctx.restore();

    // seta do jogador (sempre apontando pra cima)
    ctx.save();
    ctx.translate(cx, cx);
    ctx.fillStyle = '#fff';
    ctx.strokeStyle = '#000'; ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, -8); ctx.lineTo(6, 7); ctx.lineTo(0, 3.5); ctx.lineTo(-6, 7);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.restore();
  }

  toggleBigMap(on) {
    this._mapOpen = on;
    this.el.bigmap.classList.toggle('hidden', !on);
    if (on) this.drawBigMap();
  }
  get mapOpen() { return this._mapOpen; }

  drawBigMap() {
    const G = this.G, city = G.city;
    const c = this.el.bigmapCanvas;
    const ctx = c.getContext('2d');
    const S = c.width;
    ctx.clearRect(0, 0, S, S);
    ctx.drawImage(city.mapImage, 0, 0, S, S);
    const k = S / 1024; // escala do canvas do mapa
    const mapScale = city.mapScale, off = city.mapOffset;
    const P = (x, z) => [(x + off) * mapScale * k, (z + off) * mapScale * k];
    const dot = (x, z, color, r = 5) => {
      const [px, pz] = P(x, z);
      ctx.fillStyle = color; ctx.strokeStyle = '#000a'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(px, pz, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    };
    const M = G.missions;
    if (M.storyMarker?.visible && !M.active) dot(M.storyMarker.position.x, M.storyMarker.position.z, '#ffd36e', 6);
    dot(city.locations.taxiHub.x, city.locations.taxiHub.z, '#7dffb0');
    dot(M.raceMarker.position.x, M.raceMarker.position.z, '#ff5aa0');
    dot(city.locations.spray.x, city.locations.spray.z, '#8fd8ff');
    dot(city.locations.dealer.x, city.locations.dealer.z, '#c69fff');
    dot(city.locations.tower.x, city.locations.tower.z, '#ff5aa0', 3.5);
    dot(city.locations.lighthouse.x, city.locations.lighthouse.z, '#ffe9b0', 3.5);
    // vinis
    M.vinylMeshes.forEach((m, i) => { if (!M.vinyls.has(i)) dot(m.position.x, m.position.z, '#ff9d5c', 3); });
    // táxi/corrida ativos
    if (M.taxi) dot(M.taxi.phase === 0 ? M.taxi.from.x : M.taxi.to.x, M.taxi.phase === 0 ? M.taxi.from.z : M.taxi.to.z, '#7dffb0', 6);
    // jogador
    dot(G.player.pos.x, G.player.pos.z, '#ffffff', 6);
  }

  // ---------- loop ----------
  update() {
    const G = this.G, p = G.player;
    if (p.money !== this._lastMoney) {
      this._lastMoney = p.money;
      this.el.money.textContent = fmtMoney(p.money);
    }
    const hp = Math.round(p.health);
    if (hp !== this._lastHealth) {
      this._lastHealth = hp;
      this.el.health.style.width = clamp(hp, 0, 100) + '%';
      this.el.health.style.background = hp > 50 ? 'linear-gradient(90deg,#38e08a,#b4ff66)'
        : hp > 25 ? 'linear-gradient(90deg,#ffb84a,#ff8c1a)' : 'linear-gradient(90deg,#ff4d4d,#ff2020)';
    }
    this.el.clock.textContent = G.sky.formatClock();
    this.el.place.textContent = G.city.placeName(p.pos.x, p.pos.z);
    this.updateStars();
    if (p.inVehicle) {
      this.el.speedVal.textContent = Math.round(p.inVehicle.kmh);
    }
    this.drawMinimap();
  }

  showState(cls, big, sub) {
    this.el.overlay.className = 'screen ' + cls;
    this.el.stateText.textContent = big;
    this.el.stateSub.textContent = sub;
    this.el.overlay.classList.remove('hidden');
  }
  hideState() { this.el.overlay.classList.add('hidden'); }
}
