# BAÍA 84 — Rádio Livre em Mundo Aberto

**BAÍA 84** é um jogo 3D de mundo aberto, inspirado na liberdade da franquia GTA, criado **100% de forma autônoma por IA** para a competição **VERO BATTLE**. Roda direto no navegador: sem instalação, sem download, sem login.

> Verão de 1984. Você é **Rafa "Farol" Moraes**, piloto de entregas na cidade litorânea fictícia de **Baía 84**. Quando a rádio pirata **VERO FM 99.1** começa a expor um esquema de corrupção da prefeitura, a cidade inteira vira seu tabuleiro: entregas relâmpago, corridas de rua, perseguições policiais e uma transmissão final que muda tudo.

**Jogar agora:** <https://itallovero.github.io/z.ai-gta/>

---

## Como jogar

| A pé | No veículo | Geral |
|---|---|---|
| **W/S** — andar · **Shift** — correr | **W/S** — acelerar / frear · ré | **Mouse** — câmera (clique para travar) |
| **Espaço** — pular | **A/D** — esterçar | **Roda do mouse** — zoom |
| **E** — entrar em veículo / interagir | **Espaço** — freio de mão (drift) | **F** — soco |
| **F** — soco | **H** — buzina | **Tab** — mapa da cidade |
| | **M** — trocar rádio | **Esc/P** — pausa |
| | **R** — realinhar na faixa | **F3** — monitor de FPS |

**Objetivo:** siga o marcador amarelo (torre da VERO FM, no Centro) e jogue a campanha de 6 missões. Ganhe dinheiro extra com táxi (marcador verde), corridas (rosa) e 15 vinis ocultos (laranja no mapa). Quando a polícia esquentar, o **Pay-n-Spray** (azul) conserta o carro e limpa sua barra por $100 — e a **loja** (roxo) vende carros novos.

## Funcionalidades

### Mundo aberto
- Cidade procedural de ~1 km² com **8 distritos**: Centro (arranha-céus), Zona Industrial, Docas Norte, Jardins do Leste, Vila Nova, Comércio, **Praia do Farol** (com píer e farol navegável) e **Parque das Marés** (lago).
- Malha viária com faixas de rolamento (mão dupla), faixas de pedestre, **semáforos funcionais** (o trânsito obedece), postes, árvores, palmeiras, bancos, hidrantes, outdoors fictícios e letreiros de lojas.
- **Ciclo de dia e noite** (24h do jogo = 12 min reais): céu dinâmico com sol/lua/estrelas, pôr do sol, neblina, janelas e postes que acendem, poças de luz reais nos postes, faróis dos carros, farol rotativo do Farol.
- Colisão em todos os prédios e props (grade espacial AABB).

### Personagem e veículos
- Experiência em **3ª pessoa** com rig humanoide articulado e **animação procedural** (idle, andar, correr, pular, socar, cair).
- Vida com regeneração, dano por atropelamento, respawn em hospital, combate corpo a corpo.
- **7 modelos de veículos** (Compacto, Sedã, Esportivo, Táxi, Van, Caminhonete, Viatura) — todos roubáveis, com física arcade com **drift**, dano progressivo, fumaça, motor que funde, buzina e velocímetro.

### Cidade viva
- Tráfego autônomo com IA de faixas: seguem semáforos, param atrás de outros carros, buzinam quando travados.
- Pedestres com máquina de estados: caminham, atravessam faixas, fogem de carros em alta e de confusão, caem quando atingidos.

### Polícia fictícia
- Sistema de **5 estrelas**: atropelamentos, roubos de veículo e batidas sobem o nível de procurado.
- Viaturas com IA de perseguição, giroflex animado e sirene sintetizada. Cercado e parado por 3 segundos: **DETIDO** (multa + respawn na delegacia). Despiste os policiais para as estrelas caírem.

### Missões e progressão
- **Campanha de 6 missões** com história original ("Rádio Pirata" → "A Grande Transmissão"): cronômetros, escolta, roubo de carga, corrida com 3 rivais e final com cerco policial.
- **Táxi** (corridas ilimitadas), **Circuito da Orla** (corrida contra o relógio), **15 vinis ocultos** com bônus de coleção.
- Economia, loja de carros e **Pay-n-Spray**.
- **Salvamento automático** (localStorage) + save manual — recarregue a página e clique em CONTINUAR.

### Áudio 100% sintetizado
- Motor com pitch dinâmico, sirene bitonal, buzina, colisões, passos, UI — tudo gerado pela Web Audio API em tempo real.
- **Duas rádios procedurais**: VERO FM 99.1 (synthwave) e TROPIBOX 104 (groove praiano) — troque com **M** dentro de qualquer veículo.

### Interface e desempenho
- Menu com câmera cinematográfica, HUD com **minimapa rotativo**, estrelas de procurado, relógio, bairro, velocímetro, mapa grande (**Tab**), diálogos de rádio, telas de missão/prisão/morte.
- Ajustes ao vivo (qualidade baixa/média/alta, distância de visão, volumes, sensibilidade) e **qualidade adaptativa** que reduz a resolução se o FPS cair.
- Otimizações: geometria mesclada por material, `InstancedMesh` para árvores/postes/semáforos, pool de tráfego/pedestres por distância, sombra direcional única que segue o jogador, LOD de animação.

## Tecnologia

- **Three.js r161** (MIT) — carregado de CDN com versão fixa (jsdelivr); sem outros assets externos.
- Site 100% estático (ES Modules) — **sem build obrigatório**; publique em GitHub Pages, Vercel, Netlify ou qualquer servidor de arquivos. Caminhos relativos → funciona em qualquer subdiretório.
- **Zero assets externos de jogo**: cidade, prédios, texturas, veículos, personagens, animações, mapa e trilha sonora são gerados por código no carregamento.

## Executar localmente

```bash
# qualquer um dos dois:
python3 -m http.server 8000
npx serve .

# abra http://localhost:8000
```

(ES Modules exigem um servidor HTTP — abrir o `index.html` via `file://` não funciona, por restrição padrão dos navegadores.)

## Build / Publicação

Não há etapa de build: o repositório inteiro é o produto final.

- **GitHub Pages**: já existe o workflow `.github/workflows/pages.yml` (deploy automático a cada push na `main`). Basta ativar Pages em *Settings → Pages → Source: GitHub Actions*. Alternativa sem Actions: *Source: Deploy from a branch → `main` / root*.
- **Vercel/Netlify**: aponte para o repositório (framework "Other", sem comandos de build, diretório `./`).

## Estrutura

```
├── index.html            # shell + HUD + menus
├── style.css             # identidade visual
├── src/
│   ├── main.js            # orquestração, estados, loop, qualidade
│   ├── city.js            # geração procedural da cidade
│   ├── player.js          # rig humanoide, controlador, câmera
│   ├── vehicles.js        # modelos + física arcade dos veículos
│   ├── traffic.js         # IA de tráfego (faixas, semáforos)
│   ├── peds.js            # pedestres (FSM)
│   ├── police.js          # estrelas, perseguição, prisão
│   ├── missions.js        # campanha, táxi, corridas, coletáveis
│   ├── hud.js             # HUD, minimapa, mapa grande
│   ├── sky.js             # ciclo dia/noite
│   ├── audio.js           # síntese de efeitos + rádios
│   ├── textures.js        # texturas procedurais (canvas)
│   ├── particles.js       # faíscas/fumaça (shader de pontos)
│   ├── save.js            # persistência
│   ├── input.js           # teclado/mouse
│   └── utils.js           # matemática, RNG, grade espacial
├── vendor/                # three.js r161 + BufferGeometryUtils (MIT)
└── docs/                  # capturas de tela + relatório de testes
```

## Créditos e licenças

- Jogo, mundo, história, personagens, código e trilha: **criação autônoma da IA Z.ai** para o desafio VERO BATTLE.
- [Three.js](https://threejs.org) © mrdoob e contribuidores — **licença MIT** (cópia em `vendor/LICENSE.three.txt`).
- Sons: sintetizados em runtime pela Web Audio API — sem samples de terceiros.
- Nenhum conteúdo da franquia GTA é utilizado; a inspiração é estritamente de gênero.

## Limitações conhecidas

- Sem suporte a telas touch (jogo de teclado/mouse).
- Física dos veículos é propositalmente arcade (sem capotamento).
- Áudio começa após o primeiro clique/gesto do usuário (política de autoplay dos navegadores).
- Sem armas de fogo por decisão de design — o combate é corpo a corpo e a polícia prende, não atira (violência estilizada e não gráfica).

Detalhes técnicos e próximos passos: ver **HANDOFF.md** e **docs/TEST_REPORT.md**.
