// ============================================================
// BAÍA 84 — save.js
// Salvamento em localStorage (auto + manual)
// ============================================================

const KEY = 'baia84_save_v1';
const KEY_SET = 'baia84_settings_v1';

export class SaveSystem {
  constructor(G) { this.G = G; }

  save() {
    const G = this.G;
    try {
      const data = {
        money: G.player.money,
        health: Math.round(G.player.health),
        px: G.player.pos.x, pz: G.player.pos.z,
        missions: G.missions.serialize(),
        time: G.sky.time,
        savedAt: Date.now(),
      };
      localStorage.setItem(KEY, JSON.stringify(data));
      return true;
    } catch (e) { return false; }
  }

  load() {
    try {
      const raw = localStorage.getItem(KEY);
      if (!raw) return null;
      return JSON.parse(raw);
    } catch (e) { return null; }
  }
  hasSave() { return !!localStorage.getItem(KEY); }
  clear() { localStorage.removeItem(KEY); }

  // ---------- ajustes ----------
  saveSettings(s) {
    try { localStorage.setItem(KEY_SET, JSON.stringify(s)); } catch (e) {}
  }
  loadSettings() {
    try {
      const raw = localStorage.getItem(KEY_SET);
      return raw ? JSON.parse(raw) : null;
    } catch (e) { return null; }
  }
}
