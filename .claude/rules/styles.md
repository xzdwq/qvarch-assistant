---
paths:
  - "**/*.vue"
  - "**/*.css"
  - "src/renderer/src/lib/cssColor.ts"
  - "scripts/tailwind/**"
  - "scripts/parity/**"
---

# Стили: Tailwind v4 с префиксом `tw:`

- Стили компонентов — утилиты в разметке: `tw:flex tw:gap-6 tw:hover:bg-hover tw:[&.on]:text-accent-fg`. Без префикса — только смысловые классы (маркеры и состояния: `on`, `pill`, `nrow`). Префикс не даёт словам из кода и классам библиотек (терминал, CodeMirror) случайно стать утилитами.
- Токены — из `lib/base.css` и `styles/colors/*`, в Tailwind под теми же именами: `bg-panel`, `text-muted`, `border-border-2`, `rounded-r2`, `font-data`, `bg-stop`. Новый токен для классов — переменная в CSS + строка `--color-x: var(--x)` в `styles/tailwind.css` `@theme inline`. Единица отступов — 1px (`tw:p-8` — 8px).
- Полупрозрачность — модификатором: `tw:bg-wash/7`, `tw:bg-accent/22`, `tw:border-down/50`. `rgba(...)` цвета темы в классах не пишется.
- **Две схемы, тёмная и светлая** (`data-scheme` на корне, «как в Windows» уже решено). Белого и чёрного в разметке нет — пишется назначение (`styles/colors/common.css`):
  - накладка на поверхность — `wash/N` (светлее в тёмной, темнее в светлой), «утоплено» — `shade/N`, под диалогом — `scrim`;
  - слова сигнальных цветов — `text-warn`, `text-up`, `text-info`, `text-down`, `text-cyan`: в светлой теме они сами темнее заливок `bg-…`; вне классов — `var(--warn-text)` и другие `--*-text`;
  - белое и чёрное поверх цветной заливки или картинки — `veil/N`, `veil-dark/N`; бумага — `page` и `page-ink`, подложка сайта — `site-canvas`; выключенный переключатель — `track` и `knob`; рамка поля — `line-control`, у полей с тихой рамкой в тёмной теме — `line-field`;
  - надпись на заливке — `on-down`, `on-info`, `on-up`, `on-warn`, `on-solid`, `on-chip`, `on-accent-btn`, `on-accent-mark`, а не `text-hi`, `bg` или `panel`: в светлой они переворачиваются;
  - цвет из данных (вид, метка) — переменная `--c` на элементе и класс `text-data` (словом) или `text-on-data` (надпись на такой заливке);
  - `text-accent`, `border-accent` в светлой сами темнеют; в своём CSS для линии и слова — `var(--accent-edge)`, `var(--accent-text)`, для заливки — `var(--accent)`; тень — `rgb(var(--shadow-rgb) / calc(0.5 * var(--shadow-k)))`.
- **Новый цвет** — тёмное значение в `:root` и светлое в `:root[data-scheme='light']` того же файла (слово — от 4,5:1, знак — от 3:1). Палитры, цвет из которых сохраняется в данные (`--kind-*`, `--note-mark-*`, `--board-*`…), в светлой **не переопределяются**: иначе в данные запишется другой цвет. Следит `tests/integrations/themeColors.test.ts`.
- **Цвет в JavaScript:** `cssColor` / `cssHex` / `cssPalette` внутри `computed` или шаблона сами следуют за темой; кто рисует руками (canvas, терминал, чужая библиотека) — `watch(themeVersion, перерисовать)` из `lib/themeSignal.ts`. Прочитанный цвет надолго не запоминать.
- **Цвета — только в CSS.** Схемы и контраст — `styles/colors/theme.css` (`data-scheme`, `data-contrast` на корне: до первой отрисовки их ставит preload, дальше `lib/theme.ts`); цвета контекстов — `styles/colors/<контекст>.css`, переменные по смыслу (`--kind-task`, `--syntax-keyword`, `--ansi-red`). В коде — `var(--x)`; где нужен настоящий цвет (canvas, терминал, `<input type="color">`, цвет в данных пользователя) — `cssColor` / `cssHex` (`lib/cssColor.ts`), палитры `--x-1…n` — `cssPalette`.
- Тени и прочие повторяющиеся значения — переменные (`--shadow-menu`, `--shadow-pop-edge`…), в классах `tw:[box-shadow:var(--shadow-menu)]`.
- `lib/base.css` — в слое `base` ниже утилит: утилита компонента всегда сильнее базового вида.
- `<style>` внутри `.vue` нет. Что разметка не несёт (`:deep` в чужой DOM: v-html, CodeMirror, терминал; классы, которые ставит код) — в таблице стилей рядом: `<style scoped src="./X.css">`. Переносишь элементы в дочерний компонент — переноси и их правила в его таблицу. Компонент с несколькими корнями (элемент + `<Teleport>`) классы родителя не получает: один корень или `inheritAttrs: false` + `v-bind="$attrs"`.
- Анимации — `styles/animations.css`, имена `<Компонент>-<имя>`.
- Инструменты (`scripts/tailwind/`): `convert.mjs` — CSS компонента в утилиты с учётом каскада; `canonical.mjs` — короткая форма утилит; `colorTokens.mjs` — цвета в токены; `deadRules.mjs` / `deadVariants.mjs` — мёртвые правила и варианты.
- **Сверка вида** (`scripts/parity/`): `run.mjs <папка> [разделы]` — скрытый снимок вычисленных стилей всех экранов (с hover); `diff.mjs <до> <после> --summary [--only …]`. Базу снимать прямо перед сравнением: таймлайн дня, данные релиза и состояние SQL-блока меняются со временем.
