# Sprite Rig Studio

Editor de **sprite rigging 2D** (ossos + sprites recortados) e de **animações**, feito com Vite + React + TypeScript,
com um runtime em TypeScript puro (`rig-core`, PixiJS v8) que o jogo importa. O mesmo código desenha o preview do
editor e o personagem no jogo, então o que você vê no editor é o que roda no jogo.

```
packages/rig-core   formato (tipos + validação), matemática de ossos, interpolação, renderer PixiJS, loader
apps/editor         editor (Vite + React + zustand). O viewport usa rig-core + PixiJS direto, fora do React
apps/demo-game      "jogo" de exemplo (Vite + TS puro, sem React) que carrega a Justice exportada
samples-src/justice partes PNG + parts.json da Justice (frente, lado, costas), fonte do exemplo
scripts/build-sample.ts  gera o projeto de exemplo e o export da Justice (pnpm sample)
docs/FORMAT.md      especificação do formato (em inglês)
```

## Como rodar

Requisitos: Node 20+ e pnpm 9+ (`npm i -g pnpm`).

```bash
pnpm install
pnpm dev          # editor em http://localhost:5173 (abre já com a Justice)
pnpm dev:game     # demo do jogo em http://localhost:5174
pnpm test         # testes (vitest) das regras críticas
pnpm build        # typecheck + build de produção de tudo
pnpm sample       # regenera o exemplo da Justice a partir de samples-src/
```

Na primeira vez o editor carrega o exemplo da Justice. Depois disso ele restaura o autosave do navegador
(localStorage). Para forçar o exemplo use `http://localhost:5173/?sample` ou o botão **Sample**.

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

## O que tem no exemplo da Justice

* `front`: `idle` (respiração), `jump`, `hurt` (piscar vermelho via cor do slot)
* `side`: `idle`, `walk` (ciclo de caminhada), `punch` (evento `hit`), `jump` (eventos `takeoff`/`land`)
* `back`: `idle`

O projeto do editor está em `apps/editor/public/samples/justice.srproj.json` e o export usado pelo demo em
`apps/demo-game/public/justice/`.

## Limitações conhecidas (MVP)

* Sem deformação de malha (mesh), IK, física, constraints.
* O editor edita só a skin `default` (o formato e o runtime já suportam outras skins).
* Valores de chave e eventos são editados pelo viewport/inspector; não há editor gráfico de curvas (só presets e bezier numérico).
* Nomes de views/animações/ossos usam `prompt()` do navegador.
* Imagens muito grandes podem estourar o limite do localStorage no autosave; nesse caso salve o `.srproj.json` (`Ctrl+S`).
