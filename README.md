# Sprite Rig Studio

Editor de **sprite rigging 2D** (ossos + sprites recortados) e de **animações**, feito com Vite + React + TypeScript,
com um runtime em TypeScript puro (`rig-core`, PixiJS v8) que o jogo importa. O mesmo código desenha o preview do
editor e o personagem no jogo, então o que você vê no editor é o que roda no jogo.

```
packages/rig-core   formato (tipos + validação), matemática de ossos, interpolação, renderer PixiJS, loader
packages/rig-cli    CLI para IA/CI: info, validate, render (GIF/folha de contato), apply (scripts)
apps/editor         editor (Vite + React + zustand). O viewport usa rig-core + PixiJS direto, fora do React
apps/demo-game      "jogo" de exemplo (Vite + TS puro, sem React) que carrega a Justice, a Thrust Girl, a She-Wolf, a Viúva Ametista e a UltraPrincess exportadas
samples-src/justice partes PNG + parts.json da Justice (frente, lado, costas), fonte do exemplo
samples-src/thrust  partes PNG + parts.json da Thrust Girl (frente, lado, costas, com cabelo e faixa soltos)
samples-src/shewolf partes PNG + parts.json da She-Wolf (frente, lado, costas, com orelhas e garras soltas)
samples-src/widow   partes PNG + parts.json da Viúva Ametista (frente, lado, costas, com cadeia de cabelo e lâmina de cristal)
samples-src/princess partes PNG + parts.json da UltraPrincess (frente, lado, costas, com trança, orbe/olhos tingíveis e raio de luz)
scripts/build-sample.ts  gera o projeto e o export de cada personagem de exemplo (pnpm sample)
scripts/apply-examples.ts  reaplica os scripts de examples/scripts/ nos exemplos gerados (segunda etapa do pnpm sample)
docs/FORMAT.md      especificação do formato (em inglês)
docs/CLI.md         guia da CLI para agentes de IA (em inglês); AGENTS.md aponta para ele
docs/ANIMATION_GUIDE.md  regras de animação para IA/animadores (em inglês)
examples/scripts/   scripts de exemplo para `pnpm rig apply`
```

## Como rodar

Requisitos: Node 20+ e pnpm 9+ (`npm i -g pnpm`).

```bash
pnpm install
pnpm dev          # editor em http://localhost:5173 (abre já com a Justice)
pnpm dev:game     # demo do jogo em http://localhost:5174
pnpm test         # testes (vitest) das regras críticas
pnpm build        # typecheck + build de produção de tudo
pnpm sample       # regenera os exemplos (Justice, Thrust Girl, She-Wolf, Viúva Ametista e UltraPrincess) a partir de samples-src/ e reaplica examples/scripts/
pnpm rig <comando>  # CLI (veja "Usando com IA / linha de comando")
```

Na primeira vez o editor carrega o exemplo da Justice. Depois disso ele restaura o autosave do navegador
(localStorage). Para forçar um exemplo use `http://localhost:5173/?sample` (Justice), `http://localhost:5173/?sample=thrust`
(Thrust Girl), `http://localhost:5173/?sample=shewolf` (She-Wolf),
`http://localhost:5173/?sample=widow` (Viúva Ametista),
`http://localhost:5173/?sample=princess` (UltraPrincess) ou o seletor **Sample...** na barra de ferramentas.

No demo do jogo, `1` / `2` / `3` / `4` / `5` (ou os botões `hero`) trocam entre Justice, Thrust Girl, She-Wolf, Viúva Ametista e
UltraPrincess; `?character=thrust`, `?character=shewolf`, `?character=widow` ou `?character=princess` abre já com ela.
Os controles são os mesmos: setas andam, Espaço pula, J soca, K chute giratório, H dano (frente).

## Fluxo de trabalho

1. **Importar as partes**
   * Arraste PNGs para a janela (ou **+ PNGs**): cada imagem vira um *slot* preso no osso selecionado.
   * Ou selecione um `parts.json` **junto com** os PNGs dele (**+ parts.json**, seleção múltipla, ou arraste
     tudo de uma vez): o editor monta a *view* inteira (ossos nas articulações, pivôs, hierarquia e ordem de desenho).
2. **Ossos** (modo *Setup*): `N` cria um osso filho do selecionado. No Inspector você troca o pai
   (a posição no mundo é mantida), renomeia e ajusta X/Y/rotação/escala/comprimento.
   A ferramenta **Pivot** (`P`) move a articulação sem mover os filhos nem as imagens.
3. **Prender e ajustar sprites**: selecione o slot (Alt+clique ou duplo clique no sprite, ou pela hierarquia).
   No Inspector: osso, imagem, posição, rotação, escala, largura/altura, pivô (mudar o pivô não move a imagem),
   cor/alpha. Ordem de desenho com `[` e `]` ou ▲▼.
4. **Animar** (`Tab` → modo *Animate*): crie uma animação (+), mova o playhead e posicione os ossos.
   Com **Auto-key** ligado cada edição cria/atualiza uma key no frame atual; desligado, a pose fica pendente até
   você apertar `K`. Clique numa key da timeline para escolher a curva (linear, stepped, ease, bezier), arraste
   para mudar o tempo, `Delete` apaga. **Onion** mostra frames anteriores (vermelho) e seguintes (verde).
   **+ Event** cria eventos (ex.: `hit`, `footstep`) que o jogo recebe.
5. **Exportar** (`Ctrl+E`): baixa um zip com `character.rig.json` + `atlas.json` + `atlas.png`
   (o atlas é montado no navegador). Descompacte na pasta `public/` do jogo.
6. **Corrigir depois**: **Open** aceita o zip exportado (ou os 3 arquivos), o projeto `.srproj.json` ou PNGs.
   Ajuste e exporte de novo. Salve o projeto com `Ctrl+S` (`.srproj.json`, com as imagens embutidas).

### Views (frente / lado / costas)

Cada personagem tem uma rig completa por view (`front`, `side`, `back`...), cada uma com seus ossos, slots e
animações. Troque no seletor *view* da barra. No jogo: `rig.setView("front")`. Detalhes em `docs/FORMAT.md`.

## Atalhos

| Tecla | Ação |
|---|---|
| `Ctrl+Z` / `Ctrl+Shift+Z` ou `Ctrl+Y` | Desfazer / refazer |
| `Ctrl+S` / `Ctrl+O` / `Ctrl+E` | Salvar projeto / abrir / exportar zip |
| `Tab` | Alterna Setup / Animate |
| `Q` `W` `E` `R` `P` | Ferramentas: Selecionar, Mover, Rotacionar, Escalar, Pivô |
| `N` | Novo osso filho (Setup) |
| `Delete` / `Backspace` | Apaga a key selecionada (Animate) ou osso/slot (Setup) |
| `[` / `]` | Slot para trás / para frente na ordem de desenho |
| `Espaço` | Play / pause |
| `,` / `.` | Frame anterior / próximo |
| `Shift+,` / `Shift+.` | Key anterior / próxima |
| `Home` / `End` | Primeiro / último frame |
| `K` | Cria key do osso selecionado (todos os canais) ou do slot |
| `O` | Liga/desliga onion skin |
| `B` | Mostra/esconde ossos |
| `F` | Enquadra o personagem |
| `Esc` | Limpa a seleção |
| `H` ou `?` | Ajuda |
| Roda do mouse / arrastar com botão direito ou do meio | Zoom / pan (com a ferramenta Selecionar, arrastar no vazio também faz pan) |
| Clique no sprite / Alt+clique (ou duplo clique) | Seleciona o osso / seleciona o slot |
| `Shift` girando / escalando | Snap de 15° / escala não uniforme nos eixos do osso |
| Arrastar o nome de um campo numérico | Ajuste fino (Shift ×10, Alt ×0,1) |

## Usando no jogo (Vite + TypeScript, sem React)

```bash
pnpm add pixi.js
# copie packages/rig-core para o seu repositório (ou use este monorepo) e adicione como dependência
```

```ts
import { Application } from "pixi.js";
import { loadCharacter } from "@sprite-rig/rig-core";

const app = new Application();
await app.init({ resizeTo: window, background: "#1b1f2a" });
document.body.appendChild(app.canvas);

// public/justice/character.rig.json + atlas.json + atlas.png (o zip exportado)
const justice = await loadCharacter("/justice/character.rig.json");
const hero = justice.create({ view: "side" });   // RigInstance
hero.container.position.set(400, 500);           // (0,0) do personagem = chão entre os pés
hero.container.scale.set(0.5);                   // as partes estão em 2x
app.stage.addChild(hero.container);

hero.play("walk", true);                          // loop
hero.onEvent((e) => { if (e.name === "hit") console.log("dano!"); });
hero.onComplete((anim) => { if (anim === "punch") hero.play("idle"); });

addEventListener("keydown", (e) => {
  if (e.key === "j") hero.play("punch", false, 0.08); // sem loop, mix de 0,08 s
  if (e.key === "ArrowLeft") hero.flipX = true;        // vira a view de lado para a esquerda
});

app.ticker.add((t) => hero.update(t.deltaMS / 1000));
```

API principal do `RigInstance`: `play(nome, loop, mix)`, `stop()`, `setTime(s)`, `update(dt)`, `setView(nome)`,
`setSkin(nome)`, `flipX`, `timeScale`, `paused`, `onEvent`, `onComplete`, `animationNames`, `viewNames`.
Sem PixiJS (servidor, ferramentas, testes) importe de `@sprite-rig/rig-core/core`.

## Usando com IA / linha de comando

Existe uma CLI (`packages/rig-cli`) para criar, validar e **ver** animações sem abrir o editor — ideal para pedir a uma IA
(ou a um script) que crie ou ajuste animações. Tudo roda em Node, sem navegador. Guia completo (em inglês, escrito para agentes):
[`docs/CLI.md`](docs/CLI.md). Agentes de IA começam pelo [`AGENTS.md`](AGENTS.md).

As regras de animação (nomes de views e membros `_L/_R`/`_near/_far`, timing, limites de rotação e escala, como consertar
uma animação existente e o checklist de QA) estão em [`docs/ANIMATION_GUIDE.md`](docs/ANIMATION_GUIDE.md) (em inglês).

```bash
pnpm rig info     apps/demo-game/public/justice/character.rig.json      # views, árvore de ossos, slots, animações
pnpm rig validate apps/demo-game/public/justice/character.rig.json      # erros com caminho JSON (exit code 1 se inválido; --json)
pnpm rig apply    caminho/character.rig.json meu-script.ts --dry-run    # roda um script que edita o personagem
pnpm rig render   caminho/character.rig.json spin_kick --view side --scale 0.5   # GIF + folha de contato com frames numerados
pnpm rig render   caminho/character.rig.json spin_kick --view side --pose 0.4    # um único PNG no tempo 0,4 s
```

* O caminho pode ser `character.rig.json` (com `atlas.json` + `atlas.png` ao lado), o zip exportado ou um projeto `.srproj.json`.
  `apply` grava de volta no mesmo formato (ou em `--out arquivo.zip`), depois de validar. Nada é gravado se o resultado for inválido.
* `render` gera `<anim>_<view>.gif` e `<anim>_<view>.sheet.png` (frame, tempo e eventos sob cada quadro). Opções: `--bones`, `--onion`,
  `--fps`, `--scale`, `--format gif,png-sheet,frames`.
* Um script é curto:

```ts
import type { RigScript } from "../../packages/rig-cli/src/api";

export default ((rig) => {
  rig.use("side");
  rig.addAnimation("wave", { duration: 1, overwrite: true });
  rig.poses("wave", {
    0:   { upper_arm_near: 0 },
    0.5: { upper_arm_near: -120 },   // rotação em graus; negativo = para frente na view de lado
    1:   { upper_arm_near: 0 },
  });
  rig.addEvent("wave", 0.5, "hit");
}) satisfies RigScript;
```

* Exemplo completo: `examples/scripts/spin-kick.ts` (chute giratório de 0,8 s com evento `hit`). O catálogo side que o export não trazia está em `examples/scripts/side-catalog.ts`. `pnpm sample` aplica os dois na Justice e na Thrust Girl; na Thrust ele aplica também `examples/scripts/secondary-motion.ts` (cabelo e faixa com atraso/inércia nas animações que não têm chaves próprias para eles) e `examples/scripts/events-after-first-frame.ts`.
* Fluxo recomendado para IA: `info` → escrever o script → `apply` → `render` → olhar a folha de contato → corrigir os números → repetir.
* Depois abra o resultado no editor (**Open** no zip/projeto) para ajustes manuais; o formato é o mesmo.

## O que tem no exemplo da Justice

* `front`: `idle` (respiração), `jump`, `hurt` (piscar vermelho via cor do slot)
* `side`: `idle`, `walk` (`footstep`), `run` (`footstep`), `fly_idle`, `fly_move`, `punch` (`hit`), `kick` (`whoosh`, `hit`), `spin_kick` (`whoosh`, `hit`, `land`), `jump` (`takeoff`, `land`), `cast` (`cast`), `hurt` (`hurt`), `ko`, `down_idle`, `crawl`, `all_fours`, `grab_struggle`, `drag`, `captive_idle`
* `back`: `idle`

O projeto do editor está em `apps/editor/public/samples/justice.srproj.json` e o export usado pelo demo em
`apps/demo-game/public/justice/`.

## O que tem no exemplo da Thrust Girl

Heroína novata adulta: cabelo castanho longo, máscara dominó branca, collant branco de manga longa, emblema de anel
vermelho com centro dourado (só na frente), meia-calça branca, cinto dourado largo com faixa no quadril **esquerdo**
dela, luvas e botas brancas. Mesmas convenções de nomes da Justice (`_L` da frente = direita dela, `_L` de costas =
esquerda dela, `_near` no lado = direita dela). Diferenças no rig: ossos extras `hair` (filho de `head`) e `sash`
(filho de `pelvis`) nas três views.

* `front`: `idle` (1,6 s, quique duplo mais enérgico, cabelo e faixa atrasados), `jump` (cabelo e faixa flutuam), `hurt` (piscar vermelho, evento no frame 1)
* `side`: `idle` (base de luta saltitante), `walk` (`footstep` nos frames 1 e 13, cabelo e faixa balançando), `punch` (`hit`, chicote do cabelo), `jump` (`takeoff`, `land`), `spin_kick` e todo o catálogo side da Justice (`run`, `fly_idle`, `fly_move`, `kick`, `cast`, `hurt`, `ko`, `down_idle`, `crawl`, `all_fours`, `grab_struggle`, `drag`, `captive_idle`), com cabelo e faixa procedurais
* `back`: `idle`
* Todos os eventos ficam a pelo menos 1 frame depois de 0 s.

Fonte: `samples-src/thrust/` (o conjunto completo com referências e ferramentas de recorte fica fora do repositório).
Animações base: `scripts/thrust-animations.ts`. Projeto do editor: `apps/editor/public/samples/thrust.srproj.json`;
export do demo: `apps/demo-game/public/thrust/`.

## O que tem no exemplo da She-Wolf

Lutadora adulta, atlética e musculosa, de estilo feral, feita seguindo a ficha da personagem: macacão amarelo justo e
brilhante, capuz/máscara amarela cobrindo a cabeça inteira (sem cabelo aparente), faixa vermelha nos olhos com lentes
brancas brilhantes, duas "orelhas" vermelhas pontudas em forma de lâmina nas laterais do capuz (inclinadas para fora e
para trás; de costas o capuz é amarelo e só as lâminas são vermelhas), boca e queixo à mostra, emblema estilizado de
pássaro/asas prateado com contorno vermelho (só na frente, as costas são amarelas lisas), luvas longas vermelhas e botas
vermelhas acima do joelho, ambas com acabamento branco fino, e garras curtas nas pontas dos dedos. Mesmas convenções de
nomes da Justice. Diferenças no rig: ossos extras `ear_L` / `ear_R` (`ear_near` / `ear_far` no lado, filhos de `head`,
pivô na raiz da lâmina) e `claws_L` / `claws_R` (`claws_near` / `claws_far`, filhos das mãos, pivô na raiz das garras).
Esconder o slot `claws_*` recolhe as garras; escalar o osso faz elas "saltarem". Sem cabelo e sem faixa.

* `front`: `idle` (1,4 s, agachada larga e baixa, antebraços erguidos com as garras para fora, respiração pesada, lâminas
  tremendo), `jump` (bote, garras saltam no ar), `hurt` (piscar vermelho, lâminas para trás, garras recolhidas por
  alguns frames, evento no frame 1)
* `side`: `idle` (base feral baixa, tronco inclinado para frente, garras à frente), `walk` (andar de espreita, mais
  baixo, `footstep` nos frames 1 e 13), `punch` (golpe de garra de cima para baixo, garras saltam, `hit`), `jump`
  (bote para frente, `takeoff`, `land`), `spin_kick` e todo o catálogo side da Justice, com as orelhas procedurais
* `back`: `idle`
* Orelhas: movimento secundário pequeno (até ~7°); nos clipes sem chaves de orelha feitas à mão,
  `examples/scripts/secondary-motion.ts` gera o atraso.
* Todos os eventos ficam a pelo menos 1 frame depois de 0 s.

Fonte: `samples-src/shewolf/` (o conjunto completo com referências e ferramentas de recorte fica fora do repositório).
Animações base: `scripts/shewolf-animations.ts`. Projeto do editor: `apps/editor/public/samples/shewolf.srproj.json`;
export do demo: `apps/demo-game/public/shewolf/`.

## O que tem no exemplo da Viúva Ametista

Personagem do próprio autor, feita seguindo a ficha: mulher adulta, experiente, magra e ágil (a mais rápida da equipe,
com menos força bruta), cabelo preto liso e MUITO longo, macacão roxo brilhante com zíper na frente, ombreiras
prateadas, braçadeiras prateadas nos antebraços, cinto prateado com fivela redonda, botas roxas com joelheiras e
detalhes prateados no tornozelo, máscara roxa cobrindo nariz e boca (olhos à mostra) e costas lisas, sem emblema.
Poderes: andar nas sombras e lâminas/adagas de cristal de ametista. Mesmas convenções de nomes da Justice. Diferenças
no rig:

* Cabelo em cadeia: `hair` (filho de `head`) → `hair_mid` → `hair_tip` no lado e nas costas (na frente só `hair`, as
  duas mechas que caem sobre os ombros). Cada elo começa um pouco acima do corte e fica por baixo do anterior, para não
  abrir buraco ao dobrar.
* `blade` (só no lado, filho de `hand_near`): lâmina de cristal de ametista. O slot fica **escondido** na pose de
  setup e só aparece (com um "pop" de escala) quando ela ataca.
* Temperamento calmo, frio e calculista: os idles são quase parados (contraste com a She-Wolf), e os golpes são curtos
  e rápidos.

* `front`: `idle` (2,4 s, imóvel e equilibrada, uma respiração lenta), `jump` (0,75 s, leve e rápido), `hurt`
  (recuo curto e controlado, piscar vermelho, evento no frame 1)
* `side`: `idle` (postura parada, só a respiração e o cabelo assentando), `walk` (andar ereto e leve, `footstep` nos
  frames 1 e 13), `punch` (golpe assinatura: a lâmina de ametista surge na mão no frame 1, estocada reta em avanço com
  `hit` no frame 5, a lâmina some no fim; 0,47 s), `jump` (`takeoff`, `land`), `spin_kick` e todo o catálogo side da
  Justice, com o cabelo procedural
* `back`: `idle`
* Cabelo: nos clipes sem chaves de cabelo feitas à mão, `examples/scripts/secondary-motion.ts` gera o atraso elo por
  elo (`hair`, depois `hair_mid`, depois `hair_tip`).
* Todos os eventos ficam a pelo menos 1 frame depois de 0 s.

Fonte: `samples-src/widow/` (o conjunto completo com referências e ferramentas de recorte fica fora do repositório).
Animações base: `scripts/widow-animations.ts`. Projeto do editor: `apps/editor/public/samples/widow.srproj.json`;
export do demo: `apps/demo-game/public/widow/`.

## O que tem no exemplo da UltraPrincess

Personagem do próprio autor, feita seguindo a ficha: deusa da luz alienígena (uma "Luminis"), adulta, régia e orgulhosa. Pele
PRATEADA contínua com brilho cromado no corpo inteiro (desenhada como uma superfície cromada lisa, sem detalhes anatômicos, não
explícita), cabelo PRETO curto penteado para trás com UMA trança descendo pelas costas (sem coque), listras tribais VERMELHAS em V
nos ombros e no peito, marcas nos quadris e coxas e listras vermelhas também nas costas, ORBE de cristal redondo no peito (o
medidor de energia dela), luvas longas VERMELHAS e botas VERMELHAS acima do joelho. Sem capa, sem máscara. Os olhos brilham na
mesma cor do orbe. Mesmas convenções de nomes da Justice. Diferenças no rig:

* Trança em cadeia: `braid` (filho de `head`) → `braid_mid` → `braid_tip` no lado e nas costas; de frente a trança fica escondida
  atrás dela.
* `eyes` (filho de `head`) e `orb` (filho de `torso`), na frente e no lado: arte branca/cinza do brilho, tingida pela **cor do
  slot**. Estados de energia: AZUL = carregada (cor do setup), VERMELHO = fraca/drenada, ROSA = drenagem contínua (fraca, mas
  viva). É só uma timeline de cor no slot: `keySlot(anim, "orb", "color", t, "ff4848")`.
* `flare` + `beam` (só no lado, filhos de `hand_near`): o clarão e o raio de luz disparados do punho. Ficam **escondidos** na pose
  de setup; o raio cresce esticando o osso no comprimento (escala Y ~2,2), o clarão é uma parte separada para não deformar.
* Personalidade altiva e superior: ereta, queixo erguido, esforço mínimo; nos idles ela **flutua** um pouco acima do chão.

* `front`: `idle` (2,4 s, flutuando, pernas juntas e pontas dos pés esticadas), `jump` (salto levitando, braços abrindo),
  `hurt` (recuo curto, piscar vermelho, orbe e olhos caem para VERMELHO e voltam ao azul, evento no frame 1), `drained_idle`
  (drenagem contínua: no chão, ombros caídos, orbe e olhos ROSA pulsando)
* `side`: `idle` (flutuando, inclinada para trás, queixo erguido), `walk` (andar lento e imponente, `footstep` nos frames 1 e 15),
  `punch` (golpe assinatura: o punho recua e o orbe brilha, estocada reta e o raio sai do punho no frame 6, pico do raio com `hit`
  no frame 8, some no frame 14; 0,6 s), `jump` (`takeoff`, `land`), `drained_idle`, `spin_kick` e todo o catálogo side da
  Justice, com a trança procedural
* `back`: `idle` (flutuando), `drained_idle`
* `examples/scripts/energy-states.ts` pinta o orbe/olhos nos clipes do catálogo side: `hurt` pisca vermelho, `ko`, `down_idle`,
  `captive_idle`, `grab_struggle` e `drag` ficam vermelhos (drenada), `crawl` e `all_fours` ficam rosa (drenagem contínua).
* Todos os eventos ficam a pelo menos 1 frame depois de 0 s.

Fonte: `samples-src/princess/` (o conjunto completo com referências e ferramentas de recorte fica fora do repositório).
Animações base: `scripts/princess-animations.ts`. Projeto do editor: `apps/editor/public/samples/princess.srproj.json`;
export do demo: `apps/demo-game/public/princess/`.

## Limitações conhecidas (MVP)

* Sem deformação de malha (mesh), IK, física, constraints.
* O editor edita só a skin `default` (o formato e o runtime já suportam outras skins).
* Valores de chave e eventos são editados pelo viewport/inspector; não há editor gráfico de curvas (só presets e bezier numérico).
* Nomes de views/animações/ossos usam `prompt()` do navegador.
* Imagens muito grandes podem estourar o limite do localStorage no autosave; nesse caso salve o `.srproj.json` (`Ctrl+S`).
