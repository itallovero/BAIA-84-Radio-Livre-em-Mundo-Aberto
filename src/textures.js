// ============================================================
// BAÍA 84 — textures.js
// Todas as texturas do jogo são geradas por código (canvas 2D).
// Zero assets externos. Zero problemas de licença.
// ============================================================
import * as THREE from 'three';

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return [c, c.getContext('2d')];
}

function toTex(c, { srgb = true, repeat = false } = {}) {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; }
  t.anisotropy = 4;
  return t;
}

function noise(ctx, w, h, alpha, n = 900, shade = 0) {
  for (let i = 0; i < n; i++) {
    const v = shade ? Math.random() * 40 - 20 : Math.random() * 255;
    ctx.fillStyle = shade
      ? `rgba(${shade > 0 ? 255 : 0},${shade > 0 ? 255 : 0},${shade > 0 ? 255 : 0},${Math.random() * alpha})`
      : `rgba(${v},${v},${v},${Math.random() * alpha})`;
    ctx.fillRect(Math.random() * w, Math.random() * h, Math.random() * 3 + 1, Math.random() * 3 + 1);
  }
}

// ------------------------------------------------------------
// ASFALTO — tile 4m
// ------------------------------------------------------------
export function asphaltTexture() {
  const [c, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#4a4c55'; ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 2600; i++) {
    const g = 48 + Math.random() * 46;
    ctx.fillStyle = `rgba(${g},${g},${g + 4},${0.4})`;
    ctx.fillRect(Math.random() * 256, Math.random() * 256, Math.random() * 4 + 1, Math.random() * 4 + 1);
  }
  // rachaduras sutis
  ctx.strokeStyle = 'rgba(20,20,24,0.5)'; ctx.lineWidth = 1;
  for (let i = 0; i < 5; i++) {
    ctx.beginPath();
    let x = Math.random() * 256, y = Math.random() * 256;
    ctx.moveTo(x, y);
    for (let j = 0; j < 6; j++) { x += (Math.random() - .5) * 40; y += (Math.random() - .5) * 40; ctx.lineTo(x, y); }
    ctx.stroke();
  }
  return toTex(c, { repeat: true });
}

// ------------------------------------------------------------
// CALÇADA — tile 2m (lajes quadradas)
// ------------------------------------------------------------
export function sidewalkTexture() {
  const [c, ctx] = makeCanvas(128, 128);
  ctx.fillStyle = '#9a9aa2'; ctx.fillRect(0, 0, 128, 128);
  noise(ctx, 128, 128, 0.25, 500, 1);
  ctx.strokeStyle = 'rgba(60,60,70,0.6)'; ctx.lineWidth = 2;
  ctx.strokeRect(0, 0, 64, 64); ctx.strokeRect(64, 64, 64, 64);
  ctx.strokeRect(64, 0, 64, 64); ctx.strokeRect(0, 64, 64, 64);
  // manchas
  for (let i = 0; i < 12; i++) {
    ctx.fillStyle = `rgba(70,70,80,${Math.random() * .2})`;
    ctx.beginPath(); ctx.arc(Math.random() * 128, Math.random() * 128, Math.random() * 12, 0, 7); ctx.fill();
  }
  return toTex(c, { repeat: true });
}

// ------------------------------------------------------------
// GRAMA / AREIA
// ------------------------------------------------------------
export function grassTexture() {
  const [c, ctx] = makeCanvas(128, 128);
  ctx.fillStyle = '#3f9a4e'; ctx.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 1500; i++) {
    const g = 120 + Math.random() * 80;
    ctx.fillStyle = `rgba(${Math.random() * 60},${g},${Math.random() * 60},.45)`;
    ctx.fillRect(Math.random() * 128, Math.random() * 128, 2, 3);
  }
  return toTex(c, { repeat: true });
}

export function sandTexture() {
  const [c, ctx] = makeCanvas(128, 128);
  ctx.fillStyle = '#e8d59a'; ctx.fillRect(0, 0, 128, 128);
  noise(ctx, 128, 128, 0.16, 700, 1);
  for (let i = 0; i < 30; i++) {
    ctx.strokeStyle = 'rgba(200,180,130,.5)'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(0, i * 4 + Math.random() * 4);
    ctx.bezierCurveTo(40, i * 4 + Math.random() * 8, 90, i * 4 - Math.random() * 8, 128, i * 4);
    ctx.stroke();
  }
  return toTex(c, { repeat: true });
}

export function waterTexture() {
  const [c, ctx] = makeCanvas(256, 256);
  const grd = ctx.createLinearGradient(0, 0, 0, 256);
  grd.addColorStop(0, '#1a6f9e'); grd.addColorStop(1, '#0d4a72');
  ctx.fillStyle = grd; ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = 'rgba(255,255,255,0.16)'; ctx.lineWidth = 2;
  for (let i = 0; i < 26; i++) {
    const y = Math.random() * 256;
    ctx.beginPath(); ctx.moveTo(0, y);
    ctx.bezierCurveTo(64, y + 6, 192, y - 6, 256, y);
    ctx.stroke();
  }
  return toTex(c, { repeat: true });
}

// ------------------------------------------------------------
// FACHADAS — tile de 12m x 12m (4x4 janelas de 3m)
// Paletas por distrito. Retorna {map, emissive}
// ------------------------------------------------------------
export function facadeTexture(baseColor, style) {
  const S = 512, W = S / 4;
  const [c, ctx] = makeCanvas(S, S);
  const [ec, ectx] = makeCanvas(S, S);

  // parede base
  ctx.fillStyle = baseColor; ctx.fillRect(0, 0, S, S);
  noise(ctx, S, S, 0.12, 1600, 1);
  // faixa de "andaime"/concreto entre pavimentos
  ctx.fillStyle = 'rgba(0,0,0,0.10)';
  for (let r = 0; r < 4; r++) ctx.fillRect(0, r * W + W - 6, S, 6);

  ectx.fillStyle = '#000'; ectx.fillRect(0, 0, S, S);

  const winW = W * 0.56, winH = W * 0.6;
  for (let r = 0; r < 4; r++) for (let col = 0; col < 4; col++) {
    const x = col * W + (W - winW) / 2, y = r * W + (W - winH) / 2;
    // vidro dia
    const gg = ctx.createLinearGradient(x, y, x, y + winH);
    const dark = style === 'tower' ? '#2c445e' : '#3a546e';
    gg.addColorStop(0, '#8ec2e8'); gg.addColorStop(0.5, dark); gg.addColorStop(1, '#2a4460');
    ctx.fillStyle = gg;
    ctx.fillRect(x, y, winW, winH);
    ctx.strokeStyle = 'rgba(20,20,24,0.8)'; ctx.lineWidth = 3;
    ctx.strokeRect(x, y, winW, winH);
    // reflexo diagonal
    ctx.fillStyle = 'rgba(255,255,255,0.10)';
    ctx.beginPath(); ctx.moveTo(x, y + winH); ctx.lineTo(x + winW * .4, y);
    ctx.lineTo(x + winW * .7, y); ctx.lineTo(x + winW * .3, y + winH); ctx.fill();

    // janela acesa (para o mapa emissivo)
    const lit = Math.random() < 0.34;
    if (lit) {
      const warm = Math.random() < .75;
      ectx.fillStyle = warm ? '#ffdf9e' : '#bfe3ff';
      ectx.fillRect(x + 2, y + 2, winW - 4, winH - 4);
      ectx.fillStyle = 'rgba(0,0,0,0.35)';
      // cortina/metade apagada
      if (Math.random() < .5) ectx.fillRect(x + 2, y + 2, winW - 4, (winH - 4) * (0.3 + Math.random() * .5));
    }
  }
  return { map: toTex(c, { repeat: true }), emissive: toTex(ec, { repeat: true }) };
}

// ------------------------------------------------------------
// TELHADO
// ------------------------------------------------------------
export function roofTexture() {
  const [c, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#6e6e76'; ctx.fillRect(0, 0, 256, 256);
  noise(ctx, 256, 256, 0.3, 1200, 1);
  // caixa d'água / ar-condicionado estilizados
  ctx.fillStyle = '#8a8a92'; ctx.fillRect(40, 40, 50, 36);
  ctx.fillStyle = '#5a5a62'; ctx.fillRect(52, 34, 26, 10);
  ctx.fillStyle = '#7a7a85'; ctx.fillRect(160, 150, 60, 44);
  ctx.strokeStyle = '#4a4a52'; ctx.lineWidth = 3;
  ctx.strokeRect(40, 40, 50, 36); ctx.strokeRect(160, 150, 60, 44);
  return toTex(c, { repeat: true });
}

// ------------------------------------------------------------
// OUTDOORS — anúncios fictícios anos 80
// ------------------------------------------------------------
const ADS = [
  { bg: '#e0337f', fg: '#fff', l1: 'GOLFINHO', l2: 'REFRIGERANTE', l3: '"sabor 84"' },
  { bg: '#123a6d', fg: '#ffd36e', l1: 'VERO FM', l2: '99.1 — A VERDADE', l3: 'NO AR… SEMPRE' },
  { bg: '#1c7a4a', fg: '#eaffdd', l1: 'COCADA', l2: 'DO VOVÔ', l3: 'tradição desde 1931' },
  { bg: '#71208c', fg: '#8fd8ff', l1: 'TROPIMOVEIS', l2: 'SEU APÊ NO CENTRO', l3: 'crie seus sonhos' },
  { bg: '#b8451f', fg: '#fff', l1: 'PIZZA DOCA', l2: 'ENTREGA GRÁTIS', l3: 'tel. 84-1984' },
  { bg: '#0e5a6d', fg: '#ff9d5c', l1: 'SURF', l2: 'PRAIA DO FAROL', l3: 'alugue sua prancha' },
];
export function billboardTexture(i) {
  const ad = ADS[i % ADS.length];
  const [c, ctx] = makeCanvas(512, 256);
  ctx.fillStyle = ad.bg; ctx.fillRect(0, 0, 512, 256);
  ctx.strokeStyle = 'rgba(255,255,255,.25)'; ctx.lineWidth = 8; ctx.strokeRect(10, 10, 492, 236);
  ctx.textAlign = 'center';
  ctx.fillStyle = ad.fg;
  ctx.font = '900 64px "Segoe UI", sans-serif'; ctx.fillText(ad.l1, 256, 100);
  ctx.font = '700 44px "Segoe UI", sans-serif'; ctx.fillText(ad.l2, 256, 158);
  ctx.font = 'italic 30px "Segoe UI", sans-serif'; ctx.fillText(ad.l3, 256, 210);
  noise(ctx, 512, 256, 0.08, 300, 1);
  const t = toTex(c);
  t.userData.ad = ad;
  return t;
}
export const AD_COUNT = ADS.length;

// ------------------------------------------------------------
// PLACAS DE MÃO (letreiro emissivo de lojas) — usado em fachadas comerciais
// ------------------------------------------------------------
const SHOP_SIGNS = [
  ['MERCADO SOL', '#ffd36e', '#4a2c00'], ['FARMÁCIA LUAR', '#8fd8ff', '#062a3d'],
  ['PIZZA DOCA', '#ff9d5c', '#3d1500'], ['BAR DO NEI', '#ff5aa0', '#3d0018'],
  ['LOJA 84', '#b4ff66', '#1c3d00'], ['LOTÉRICA', '#c69fff', '#21003d'],
  ['PASTEL & CIA', '#7dffb0', '#00331d'], ['DISCOS VINIL', '#ff6a6a', '#3d0000'],
];
export function shopSignTexture(i) {
  const [txt, bgc, fgc] = SHOP_SIGNS[i % SHOP_SIGNS.length];
  const [c, ctx] = makeCanvas(512, 128);
  ctx.fillStyle = '#101018'; ctx.fillRect(0, 0, 512, 128);
  ctx.fillStyle = bgc; ctx.fillRect(12, 20, 488, 88);
  ctx.fillStyle = fgc; ctx.textAlign = 'center';
  ctx.font = '900 52px "Segoe UI", sans-serif';
  ctx.fillText(txt, 256, 82);
  const t = toTex(c);
  t.userData.signName = txt;
  return t;
}
export const SIGN_COUNT = SHOP_SIGNS.length;

// ------------------------------------------------------------
// PINTURA DOS VEÍCULOS (flat) — só cor sólida com brilho
// ------------------------------------------------------------
export function carPaintTexture(hex) {
  const [c, ctx] = makeCanvas(64, 64);
  ctx.fillStyle = hex; ctx.fillRect(0, 0, 64, 64);
  noise(ctx, 64, 64, 0.07, 80, 1);
  return toTex(c);
}
