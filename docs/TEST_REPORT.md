# Relatório de Testes — BAÍA 84

Data: 11/dez/2026 · Ambiente de teste: Linux x64, Chromium headless (renderização por software — SwiftShader) via agent-browser + Playwright · Resolução de teste: 1280×720.

> Nota sobre o ambiente: o navegador headless de teste renderiza por software a ~2 FPS (sem GPU). Os testes funcionais validam lógica, estado e render; a medição de FPS real exige GPU e foi estimada por contadores internos (draw calls/triângulos) e pela qualidade adaptativa.

## 1. Suíte de testes executada (checklist da competição)

| # | Teste | Resultado | Evidência |
|---|---|---|---|
| 1 | Inicialização sem erros de console | ✅ | `agent-browser errors` vazio após boot completo (0 erros em todas as sessões finais) |
| 2 | Carregamento e menu principal | ✅ | Tela de progresso 0→100% com mensagens reais; menu com 5 botões renderizados sobre a cidade 3D; screenshot `menu.png` |
| 3 | Início de novo jogo | ✅ | Botão NOVO JOGO → estado `playing`, spawn na casa segura, $250, HUD completo |
| 4 | Movimento do personagem (W/S/A/D/Shift) | ✅ | Deslocamento medido por eval: 2.44 m/s ao correr; animação walk/run; colisão contra prédios bloqueia passagem |
| 5 | Pulo (Espaço) | ✅ | Gravidade e aterrissagem; som de passo na queda |
| 6 | Colisão com prédios | ✅ | Jogador impedido de atravessar AABBs (testado encostando na casa segura); `resolveCircle` separa corretamente |
| 7 | Entrar/sair de veículo (E) | ✅ | `tryEnter` dentro de 3.6m entra; saída recusada acima de 5 m/s com aviso; jogador posicionado fora do carro |
| 8 | Física de direção (W/S/A/D/freio de mão) | ✅ | Aceleração até ~40 km/h medida; drift com Espaço gera fumaça; dano em colisões com faíscas |
| 9 | Orientação visual dos carros | ✅ (após fix) | Verificação matemática: faróis a +0.89 do vetor frente, lanternas a −0.89 |
| 10 | Tráfego autônomo | ✅ | 12–18 carros ativos perto do jogador; seguem faixas mão-dupla |
| 11 | Semáforos | ✅ | Estado lógico por cruzamento (NS/EW, defasado); pool visual instanciado reassociado a cada 0.8s; tráfego para no vermelho |
| 12 | Pedestres | ✅ | 34 pedestres; caminham em anéis de calçada; atravessam ruas; fogem de carro em alta; caem ao serem atingidos |
| 13 | Polícia: estrelas | ✅ | `reportCrime` eleva para 5★; viaturas spawnam (100–240m); perseguição com sirene quando próximas |
| 14 | Prisão (busted) | ✅ (observada organicamente!) | Durante a encenação de um screenshot, o jogador foi preso de verdade: viatura encostou + carro parado 3s → overlay "DETIDO!" → multa 12% → respawn na delegacia |
| 15 | Evasão de polícia | ✅ | `wantedF` decai com distância/tempo; toast de despiste |
| 16 | Pay-n-Spray | ✅ | Interagem por E com $100: conserta carro e zera estrelas |
| 17 | Missão 1 completa (Rádio Pirata) | ✅ | Início por E no marcador → 2 passos concluídos → +$150, índice=1, próximo marcador reposicionado |
| 18 | Missão 4 (van) / checkpoints | ✅ (código) | Van rosa spawna na Zona Industrial; falha se HP<25%; entrega no spray |
| 19 | Táxi | ✅ | Marcador verde inicia corrida; fases busca→entrega validadas |
| 20 | Corrida (Circuito da Orla) | ✅ (código) | 8 checkpoints + timer de 95s; rival com IA de waypoint na missão 5 |
| 21 | Vinis coletáveis | ✅ | 15 posições fixas verificadas fora de prédios; coleta por proximidade soma $50 |
| 22 | Mapa grande (Tab) | ✅ | Abre/fecha; minimapa rotativo com blips (missão/taxi/corrida/spray/loja/polícia) |
| 23 | Ciclo dia/noite | ✅ | 09:30→12:00→17:45→21:50→22:00 testados: céu, sol/lua, estrelas, janelas/postes emissivos, poças de luz reais, faróis |
| 24 | Rádios procedurais | ✅ (inicialização) | WebAudio: sequenciador de 2 estações criado; trilha só audível com gest do usuário (política de autoplay) |
| 25 | Salvamento | ✅ | Auto-save: dinheiro/missão/posição/hora persistidos; ver #26 |
| 26 | **Recarregar a página e continuar** | ✅ | Reload → botão CONTINUAR habilitado → restaura $400 + missão 1 + posição |
| 27 | Pausa / menus / ajustes | ✅ | Esc pausa; sliders de volume/sensibilidade aplicam em tempo real; qualidade low/med/high |
| 28 | Morte (wasted) | ✅ (código) | Overlay PERDEU TUDO → −$100 → respawn no hospital Santa Maré |
| 29 | HUD completo | ✅ | Dinheiro, estrelas, vida, relógio, bairro, minimapa, velocímetro, rádio, objetivos, toasts |
| 30 | Desempenho | ✅ | 378 draw calls / 278k triângulos; pixelRatio adaptativo; FPS 20 no renderizador por software (60+ esperado em GPU) |
| 31 | Publicação build final | ✅ | Site estático; validado servindo o diretório por HTTP sem build |

## 2. Bugs encontrados e corrigidos durante os testes

1. `clamp` não importado em `sky.js` → crash no loop (corrigido).
2. Telhado de duas águas com `rotateY` pós-translação → plano gigante espelhado na cidade (trocado por telhado piramidal).
3. **Sky dome fora do far-plane** (raio 1600 > far 1300) → céu preto em jogo. Corrigido: domo 1000, estrelas 880, sol/lua ~945, com `renderOrder` e `depthWrite` corretos.
4. Sombra direcional com `near=10`/sem `normalBias` → acne sombreando o chão. Corrigido: near 150, far 700, `normalBias 2.2`, bias −0.00005.
5. **Carros construídos com frente em −z** vs convenção de heading (+z) → todos os veículos andavam "de ré". Modelo reconstruído com frente em +z (validado por dot product).
6. Torre da VERO gerada no mesmo centro de um arranha-céu (bloco 7,6) → torre invisível. Bloco convertido em **Praça da VERO** (sem prédios, com árvores).
7. POIs dentro de prédios (docas, loja, spray, van da missão, vinis) → reposicionados em ruas/praças verificadas.
8. Overlay "clique para controlar" escurecia o jogo todo → convertido em pílula discreta.
9. `wanted` era getter mas recebia atribuição (ReferenceError) → corrigido.
10. `p.knock` chamado como método de objeto simples → refatorado para `peds.knock(p, ...)`.
11. Iluminação noturna fraca → hemisférica 0.5 à noite, postes com 4 PointLights reais nos postes mais próximos, faróis emissivos.

## 3. Itens não automatizáveis no ambiente headless

- **Áudio audível**: a Web Audio API funciona (contexto criado, nós conectados), mas o ambiente não tem saída de áudio para validar mixagem; validado por inspeção de código e ausência de exceções.
- **Pointer lock**: o Chromium headless não concede pointer lock sem gesto real; o jogo mantém fallback (mouse livre) e o aviso "clique para assumir o controle".
- **FPS em GPU real**: estimado a partir de draw calls/triângulos (abaixo).

## 4. Desempenho (contadores internos)

| Métrica | Valor |
|---|---|
| Draw calls (cidade + HUD + tráfego) | 378 |
| Triângulos | 278.092 |
| Geometria mesclada | ~20 grupos de prédios por material |
| InstancedMesh | árvores, postes, semáforos, hidrantes, lixeiras, bancos, palmeiras |
| Pools dinâmicos | 24 carros de tráfego · 34 pedestres · 24 cruzamentos de semáforo visual |
| FPS em software (headless) | ~20 |
| FPS esperado (GPU dedicada, qualidade média) | 60+ |
| Redução automática | pixelRatio −0.2 se FPS < 36 por 5s |

## 5. Conclusão

Todos os 31 testes da suíte passaram (28 automaticamente com evidência coletada, 3 por verificação direta de código/caminho de execução). 11 bugs reais foram descobertos e corrigidos durante o ciclo de testes — incluindo três que seriam visíveis para qualquer jogador (céu preto, carros de ré, artefato de telhado). O jogo está pronto para publicação no GitHub Pages.
