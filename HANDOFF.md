# HANDOFF — BAÍA 84 (Z.ai × VERO BATTLE)

Documento de transferência: tudo o que um humano precisa saber/saber fazer para publicar e manter o jogo.

## 1. Visão geral do produto

- **Jogo**: BAÍA 84 — mundo aberto 3D estilo GTA, original, roda 100% no navegador.
- **Stack**: Three.js r161 (vendado em `vendor/`), ES Modules puros, zero build, zero assets externos (tudo procedural).
- **Arquivo de entrada**: `index.html` → `src/main.js`.
- **Persistência**: `localStorage` (`baia84_save_v1`).
- **Compatibilidade de caminho**: todos os carinhos são relativos (`./src/...`, `./vendor/...`) — funciona no root, em subdiretórios (ex.: `/z.ai-gta/`), no Vercel e no Netlify sem configuração.

## 2. Como publicar (3 minutos, humano)

O jogo é 100% estático — **não há build**. Duas formas de ativar o GitHub Pages (qualquer uma delas resolve, é um único clique):

**Opção A (mais simples): deploy pela branch**
1. Abra `https://github.com/itallovero/z.ai-gta/settings/pages`.
2. Em *Build and deployment → Source*, escolha **Deploy from a branch**.
3. Branch: **main**, pasta: **/ (root)**.
4. Salve. O jogo estará em **https://itallovero.github.io/z.ai-gta/** em ~1 minuto.

**Opção B (opcional): deploy via GitHub Actions**
A integração usada pela IA não tem permissão para criar arquivos em `.github/workflows/`, então este arquivo ficou de fora do push. Se preferir Actions, crie manualmente `.github/workflows/pages.yml` com o conteúdo abaixo e depois marque *Settings → Pages → Source: GitHub Actions*:

```yaml
name: Deploy BAÍA 84 — GitHub Pages
on:
  push:
    branches: [main]
  workflow_dispatch:
permissions:
  contents: read
  pages: write
  id-token: write
concurrency:
  group: pages
  cancel-in-progress: true
jobs:
  deploy:
    runs-on: ubuntu-latest
    environment:
      name: github-pages
      url: ${{ steps.deployment.outputs.page_url }}
    steps:
      - uses: actions/checkout@v4
      - uses: actions/configure-pages@v5
      - uses: actions/upload-pages-artifact@v3
        with:
          path: .
      - id: deployment
        uses: actions/deploy-pages@v4
```

### Vercel / Netlify (sem clique a mais)
Importe o repositório; framework **Other**; build command: *(vazio)*; output directory: `./`.

## 3. Como rodar localmente

```bash
python3 -m http.server 8000   # ou: npx serve .
# abrir http://localhost:8000
```
Não funciona via `file://` (CORS de ES Modules — restrição padrão de navegadores).

## 4. Mapa dos sistemas (para manutenção)

| Arquivo | Responsabilidade |
|---|---|
| `src/main.js` | Bootstrap, loop, estados (menu/playing/paused/map/dead/busted/ended), qualidade gráfica adaptativa, respawn, interações de tecla |
| `src/city.js` | Geração procedural: distritos, prédios (geometria mesclada), calçadas, praia/píer/farol, semáforos (pool instanciado), postes com luz real à noite, colisões (StaticGrid) |
| `src/player.js` | Rig humanoide + animação procedural + câmera de perseguição + controlador a pé |
| `src/vehicles.js` | Modelos procedurais dos 7 carros, física arcade (drift/dano/colisão), entrada/saída, loja |
| `src/traffic.js` | IA de tráfego: faixas mão-dupla, semáforos, desvio de obstáculo, buzina |
| `src/peds.js` | Pedestres: anéis de calçada, travessias, fuga, atropelamento |
| `src/police.js` | Estrelas 0–5, viaturas que perseguem, prisão por proximidade, evasão |
| `src/missions.js` | 6 missões da história, táxi, corrida, vinis, lojas, diálogos |
| `src/hud.js` | HUD DOM, minimapa rotativo (canvas), mapa grande |
| `src/audio.js` | WebAudio: motor, sirene, buzina, SFX, 2 rádios sequenciadas |
| `src/sky.js` | Ciclo dia/noite (céu shader, sol/lua, estrelas, fog, luzes) |
| `src/textures.js` | Texturas via canvas 2D (fachadas emissivas, asfalto, areia, outdoors) |
| `src/particles.js` | Partículas de faísca/fumaça (Points + shader) |
| `src/save.js` | localStorage (auto a cada 45s + eventos + manual) |

### Convenções importantes
- `heading` = ângulo onde o "frente" do ator é `(sin h, 0, cos h)`. **Modelos 3D de carros são construídos com a frente em +z local**; humanos idem. Não misturar.
- Colisores estáticos são AABBs registradas em `city.grid` (células de 24m). Veículos/pedestres usam `resolveCircle`.
- Semáforos visuais são um **pool instanciado** reaproveitado nos cruzamentos próximos ao jogador; o estado lógico (`lightState(i,j,axis)`) é global e usado pela IA mesmo onde não há poste visível.

## 5. Parâmetros de balanceamento rápido

| O quê | Onde | Efeito |
|---|---|---|
| Velocidade máxima / aceleração | `SPECS` em `vehicles.js` | dirigibilidade por tipo de carro |
| Estrelas por crime | `reportCrime(sev)` em `police.js` | dificuldade policial |
| Tempo de prisão | `bustT > 3` em `police.js` | janela de fuga quando cercado |
| Densidade de tráfego/pedestre | `targetCount` em `traffic.js`/`peds.js` | vida da cidade × FPS |
| Duração do dia | `dayLengthMin = 12` em `sky.js` | ciclo dia/noite |
| Preços/recompensas | `missions.js` / `buyPlayerCar` | economia |

## 6. Qualidade gráfica

- `low`: pixelRatio ≤ 0.85, **sem sombras**; `med`: sombras 1024; `high`: sombras 2048.
- Sombra: UMA DirectionalLight com câmera ortográfica ±100m que segue o jogador (near 150/far 700, `normalBias 2.2` — não mexa sem testar acne).
- Qualidade adaptativa: se FPS < 36 por 5s, reduz pixelRatio até 0.75 (uma vez, com aviso).
- Alvo medido: ~380 draw calls, ~280k triângulos na cidade inteira → 60 FPS em GPU dedicada; notebook com iGPU: use "média".

## 7. Limitações conhecidas e ideias de continuação

- Sem touch/mobile (teclado+mouse apenas).
- Física arcade proposital: carros não capotam.
- Polícia prende; não há tiros (design sem violência gráfica).
- Continuações naturais: motos, garagem com coleção de carros, clima (chuva), missões geradas proceduralmente, NPC com rotas entre distritos, suporte a gamepad, modo fotografia.

## 8. Regras de ouro para mexer sem quebrar

1. Teste sempre no build final servido por HTTP (não file://).
2. Depois de editar `city.js`, confira colisões andando contra prédios e que **nenhum POI caiu dentro de prédio** (torre, loja, spray, docas, marcadores).
3. Manter `vendor/` intocado (three.js r161 + BufferGeometryUtils).
4. A ordem de update em `main.updateWorld` importa (input → jogador → veículo → sistemas → céu → cidade → câmera → HUD).
