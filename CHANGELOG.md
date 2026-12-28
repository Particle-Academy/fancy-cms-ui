# Changelog

All notable changes to this project are documented here.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

> **Pre-1.0:** breaking changes land in MINOR releases. Read the entry, not the
> version number.

> **0.2.0 and 0.3.0 are missing below.** This file was last updated at 0.1.1 and
> the two releases after it were never written up; `git log` is the record for
> those. Noted rather than quietly back-filled from memory.

## [Unreleased]

## [0.20.0] - 2026-12-28

Update `particle-academy/fancy-cms` together with this package: both check the
same `echart` options, and must agree.

### Changed

- **May need a look in your app: an `echart` now takes its text and line colours
  from the page.** Axis labels, legend, titles, `visualMap`, `dataZoom`, radar,
  calendar and gauge text kept ECharts' own grey, which is hard to read on a dark
  page. They now use the figure's text colour, and axis and grid lines use the
  same colour at 20%. Light pages change a little too: this text usually gets
  darker and axis lines lighter. **What to do:** nothing if that is welcome. A
  colour written in the option always wins, so to keep a grey, set it there, for
  example `"legend": { "textStyle": { "color": "#54555a" } }`. A chart with its
  own `backgroundColor` keeps ECharts' colours when the page's text would not
  show on it.

### Fixed

- **A column may have any name.** An `echart` was refused when a row in
  `dataset.source` had a column called `target`, `image`, `map`, `link`,
  `className` or another word the option rules forbid. Column names in rows, and
  in keyed columns, are now data. `__proto__`, `constructor` and `prototype` stay
  refused, every value is still checked, and `series[].data` keeps the strict
  rules. **What to do:** nothing. If you renamed columns to get around this, you
  can name them back.
- **A refused option says so.** The figure gets `data-cms-echart-refused` with the
  first refused path, for example `$.dataset.source[0].name`, in the browser, and
  a development build logs one console warning with the node's id and that path.
  **What to do:** nothing. A bound option whose data has not arrived counts as
  refused until it does.
- **An `echart` that was drawn is taken down when new data makes its option
  refused.** It used to draw the refused option. **What to do:** nothing.
- **An `echart` follows a light/dark switch.** It read the page's colours once, so
  it kept the old ones until a reload. **What to do:** nothing.
- `chart` and `echart` read a text colour written as `oklch()` and similar, so
  their lines are faint there too. **What to do:** nothing.

## [0.19.0] - 2026-12-28

### Added

- **May need a change in your app: people can now edit an element's own content
  in the inspector.** Headings, links, buttons, lists, callouts, charts, KPI
  tiles, tables, leaderboards, page inputs and every island you register get
  fields built from their descriptions, in `Editor` and in `EditablePage`. Until
  now most of these could only be changed by an agent or in code. **What to do:**
  nothing if that is welcome. To keep the inspector as it was, pass
  `inspectorFields={{ generated: false }}`; to allow it for some elements, pass a
  list of types, `inspectorFields={{ generated: ["heading", "button"] }}`; to
  hide only the JSON field, `inspectorFields={{ json: false }}`. **These settings
  are not a permission.** If someone must not change something, refuse the change
  where your app saves it.
- **The fields keep the description's rules.** A value the description does not
  allow is not applied, and the field says why. A link goes through the
  renderer's own check. Content that already breaks a rule stays as it is until
  someone edits it. Each edit is a `set_node_props`, so undo, conflicts and
  presence work as before. Nothing to do.
- **Values from data are kept.** A `$bind` shows as "From data: path" and only
  "Replace with a fixed value" changes it, in lists and in the JSON field too.
  Undo restores the whole binding. The panel marks a value replaced this way for
  as long as the editor is open; the page itself does not record it.
- **Lists can be edited by keyboard**: add, remove, and move with the arrow
  buttons or Alt with the up and down arrow keys. When someone else changes the
  list meanwhile, an edit stays with its own item, or the editor asks.
- **Unfinished text is kept.** JSON or a value that cannot be applied yet stays
  when the selection moves or another change arrives, and the panel says where
  it is.
- `islands` on `Editor`, `Canvas` and `EditablePage`: pass the registry your page
  renders with, so your islands are drawn while editing and get fields. **What to
  do:** pass it if you register islands; without it they keep the placeholder.
- `inspectorFields.labels` and `inspectorFields.describeField` translate every
  word of the new fields. English is the default, and `INSPECTOR_FIELD_LABELS`
  lists them all.

### Changed

- **`EditablePage` shows the new fields for a described element instead of its
  plain property list.** A bound value there is now replaced through its own
  action, and a path is no longer edited in place: replace the value, then
  connect it again. Other elements keep the list they had.

### Fixed

- `EditablePage` no longer writes over a heading, text or rich text that comes
  from data: selecting one and leaving it saved the text on screen in place of
  the binding. Such text is not editable on the page now; the panel shows its
  data path, and "Unbind" makes it plain text again.
- Editing a path in the `EditablePage` property list no longer drops the
  binding's `$params`, `$scope` and `$source`.
- Typing in the `EditablePage` panel while a heading, text or rich text is
  selected no longer loses the focus after each key.

## [0.18.1] - 2026-12-28

### Fixed

- **Bindings inside an `echart` option are listed.** `dataRequests()` and `dataQueries()` looked only
  at each prop's own value, so data bound inside `option`, as the README says to
  write it, was never requested and the chart stayed empty without an error.
  They now list every `{ "$bind" }` the option holds, with its `$params` and
  `$scope`. The binding's `prop` says where it is, for example
  `option.series.0.data`, and `expects` is null there. **What to do:** nothing,
  if your app fetches what is listed. If your code looks a request's `prop` up
  among the node's props, allow for these longer places. ([fancy-cms#5](https://github.com/Particle-Academy/fancy-cms/issues/5))

## [0.18.0] - 2026-12-27

### Changed

- **May need a change in your app: the `react-fancy:Chart` island no longer hides
  points without a number.** A bar, slice or sparkline value of `null` was left
  out, label included. It now reaches the chart, and **react-fancy 6.36.0 or
  later** draws it as a gap with its label in place. **What to do:** if you place
  this island, update react-fancy to 6.36.0 in the same step. An older version
  draws `null` as 0.
- **The island's schema accepts `null` for a missing value** in `data`, `series`
  and `values`, so an editor or an agent can say "no figure" instead of 0. Update
  `particle-academy/fancy-cms` to its matching release, 0.12.0, which validates
  the same schema.

### Added

- `valueLabels` on the `react-fancy:Chart` island changes or translates the words
  for a missing value (`missing`, `noValue`, `incomplete`). Nothing to do.
- **Table columns can show dates.** Give a column `"format": "date"` and, if you
  like, `dateStyle` short, medium (the default) or long. The value is a calendar
  date or an ISO date-time, and the day printed is the one written in it, in any
  time zone. The words follow the new page setting `meta.locale` (en, es, de, ru
  or zh; anything else is English), which changes nothing else on the page.
  Sorting goes by time. **What to do:** nothing for existing pages: a column
  without the format prints as before. To use it, upgrade together with
  `particle-academy/fancy-cms` at its matching release, and send dates in ISO form.
- **`nowrap` on a table column** keeps its cells on one line, and the table
  scrolls sideways when it is too wide. Date columns do this by default.
  **What to do:** set `"nowrap": false` on a date column that should wrap. A
  table whose `columns` are bound to host data gets one short rule more in its
  stylesheet; an app that compares stored CSS regenerates its copy once.
- **A page in a panel can follow the panel's width.** `<CmsPage breakpoints="container">`
  makes the `md` and `lg` styles measure the page itself instead of the window,
  and puts one element around the page. **What to do:** nothing unless you want
  it: the default prints the same bytes as before. If you turn it on, give the
  page and its stylesheet the same value, on the server and in the browser, and
  read the limits in `AGENTS.md`: `vw` and `vh`, and the kit components on the
  page, still follow the window.

## [0.17.0] - 2026-12-27

### Added

- **`ownsElement()`: a custom renderer can draw a node's own element.** Since
  0.9.0 the page creates the element itself, so a custom `button` or `link` that
  is itself a link came out as a link inside a link. A renderer wrapped in
  `ownsElement()` gets no element around it. It receives `element`, with the
  `tag` and `props` the page would have used, including the checked `href`, and
  `hrefRefused` when an unsafe link was dropped. A development build warns once
  per node type when the props do not reach exactly one element, or when a
  button or link draws another link than the checked one. **What to do:** nothing breaks. If you
  replace `button` or `link` with a component that renders its own link, wrap
  that renderer in `ownsElement()` and spread `element.props` onto it; `AGENTS.md`
  shows how. All other renderers work as before.
  ([#4](https://github.com/Particle-Academy/fancy-cms-ui/issues/4))

## [0.16.0] - 2026-12-26

### Changed

- **The base stylesheet's last fixed colours can be overridden.** Callout
  borders and backgrounds, the divider line, the code block's background and
  text, and the primary button's text are now `var(--cms-page_<name>, <colour>)`,
  each falling back to the colour it had. The names are listed in `AGENTS.md`;
  set them in the host's own CSS. A document's theme cannot set them, because
  theme keys never keep an underscore. The emitted CSS text changes, but no
  colour does until you set a variable. **What to do:** upgrade together with
  `particle-academy/fancy-cms` at its matching release, because both must emit the same CSS. An
  app that compares stored CSS byte for byte sees a difference once;
  regenerate the stored copy.

## [0.15.1] - 2026-12-23

### Fixed

- **A radius on an image node now rounds the picture.** The radius was written
  on the wrapper, which does not clip, so the picture kept square corners unless
  the node also set `overflow: hidden`. The picture now inherits the wrapper's
  radius. **What to do:** upgrade together with `particle-academy/fancy-cms` at its
  matching release, because both must emit the same CSS. Images that already set
  a radius without clipping will look rounded after the upgrade; set the radius
  to 0 where you want square corners.

## [0.15.0] - 2026-12-21

### Security

- Patch the cross-spawn development dependency tree for GHSA-ghv9-86vm-4v8m on Windows; the published package is unchanged.

- Patch the Vite development dependency tree for GHSA-p4f5-76q4-ffq7; dev-server only; the published package is unchanged.

**Upgrade with `particle-academy/fancy-cms` at its matching release.** Both now
know the `echart` node and render kit islands' text fallbacks; a page rendered by
one and hydrated by an older version of the other differs inside those nodes.
Nothing else to do: no existing node renders differently.

### Added
- **Every kit component as an island**, on a new `./kit` entry:
  `registerIslands(defaultIslands, kitIslands)`. 180 island types named
  `<package>:<Component>` (`react-fancy:Tabs`, `fancy-sheets:Spreadsheet`,
  `fancy-3d-three:Stage` and the rest), across 38 lazily loaded family chunks.
  The inventory behind it, with every component that is a part of another or
  not placeable and why, is `src/kit/manifest.json`.
  - The catalogue (`KIT_ISLAND_CATALOGUE`, `src/kit/catalogue.json`) is
    **generated from the components' real prop types** by
    `npm run kit:generate`; `npm run kit:check` and the test suite fail when a
    component's props change and its schema does not.
  - Props are data only: functions, React elements, markup, script URLs and
    styling props never reach a schema, and at render a kit island receives only
    the props its schema declares, with every URL through the scheme check.
  - Each island renders its text fallback on the server (`textFallback`), and a
    container island (`slot: "children"`: Card, Grid, Modal body, Reveal...)
    renders its child nodes; the component replaces it after hydration.
    `data-cms-island-ready` marks a mounted island.
  - Not in `defaultIslands`, deliberately: the entry's lazy imports name the
    whole kit, and a bundler resolves them at build time, so a host without
    the whole kit would fail to build. Opt in with the `./kit` entry.
- **The `echart` node** (CC-fancy-0035): any ECharts chart from a validated
  option with `$bind` data slots. `validateEchartOption` refuses unknown
  top-level keys and series types, functions and code-like formatters, any
  string with markup, `javascript:`, `url(` or an `image://` symbol, and rich
  text, extra CSS, links, images and DOM targets at any depth; the resolved
  option is validated again, and tooltips render as rich text, never HTML. The
  server renders its caption and summary.
- **`react-fancy:Chart`**: react-fancy's bar, horizontal-bar, stacked-bar,
  line, area, pie, donut and sparkline charts as one island (CC-fancy-0035).
- Island descriptors may carry `package`, `slot` and `textFallback`.
- A kit island wider than the page (a spreadsheet grid, a fixed-size slide on
  a phone) scrolls inside a labelled, focusable region instead of widening the
  page; a component that fits gets no extra attributes or tab stop.

### Changed

- **Chrome colours read the kit-wide `--fancy-*` tokens.** Hex colours in this package's own chrome (panels, borders, text, focus and selection) now resolve through react-fancy's semantic roles (`--fancy-surface`, `--fancy-text-muted`, `--fancy-border-dark`, ...) or a `--fancy-p-*` primitive, with the same hex as the fallback. Package-local variables keep working and still win when set. **Nothing to do:** with no token set, every colour is unchanged. Document content, data colours and colours handed to a canvas or editor engine stay literal.
- **The rest of the editor's interface reads the tokens too.** Muted text, layer rows, the selection tint, the icon fields' borders, the on-page toolbar's text, border, active and open buttons, and the node inspector's inputs and small buttons were still fixed colours. The drag guides now read `--fcms-drop`, like the drop marker. **Nothing to do:** with no token set, every colour is unchanged. The drop marker, white halos and shadows stay literal, and so does everything that is page content: the published page and its CSS are byte-identical.
- **CI: the lab-certificate gate verifies against the lab's rotated key list.**
  The lab's first signing key is retired: certificates it already issued still
  verify, and nothing new it signs ever can. Consumers do nothing.
- Dev dependencies: the kit's UI packages (first-party), so the generator can
  read their types and the suite can render them. `.npmrc` sets
  `legacy-peer-deps`, as CI already did, so their third-party peers are not
  installed. react-fancy's dev pin moves from 4.10 to 6.24; the icon provenance
  NOTICE names it (the Lucide data is unchanged).
- Rebranded the display name to Fancy Dev Kit (README and package description). Package names, the npm scope, URLs and the `fancy-ui` MCP id are unchanged.
- **Docs:** `AGENTS.md` added: the guide to using this package (install, its entries on the Fancy MCP catalog server, API essentials, traps), and it ships in the package. `CONTRIBUTING.md` added for the contributor notes, with `CLAUDE.md` as a symlink to it. The README points to the MCP server and to `AGENTS.md`. No code changed; nothing to do.
- CI: re-pin org third-party allowlist to 2614224

## [0.14.1] - 2026-11-13

**Upgrade `@particle-academy/fancy-cms-ui` and `particle-academy/fancy-cms`
together, to 0.14.1 and 0.9.1.** `CmsPage` now writes a
`data-cms-wrap="anywhere"` attribute on text nodes, KPI values and leaderboard
labels that hold a long token, and fancy-cms 0.9.1's `PageRenderer` writes the
same. Markup server-rendered by one and hydrated by an older version of the
other differs by that attribute. Nothing else to do: no API changed, and a
node's own `overflowWrap` still wins.

### Fixed

- **Ordinary words, prices and stats no longer break mid-word at tablet
  widths** (a regression in 0.14.0). The S11 fix gave every text node
  `overflow-wrap: anywhere`, which lowers min-content, so grid tracks and flex
  items shrank below whole words: lab runs 542 to 554, under two builder
  models, showed "Discriminatio/n" in a three-column grid at 768px, menu prices
  as "$/9" and "$2/2", and a "41%" stat as "4/1/%". Text nodes now get
  `overflow-wrap: break-word`, which breaks a word only when it cannot fit its
  line and leaves min-content alone. A text, heading, link, callout or list
  node whose rendered text holds a long token (20 code points or more with no
  space, hyphen or dash: a URL, an email, hostile input) is marked
  `data-cms-wrap="anywhere"` and keeps `anywhere`, so S11 stays fixed: that
  token alone cannot widen a grid track, a flex row or the page. A node's own
  `overflowWrap` still wins. Measured in Chrome by the new
  `parity/text-wrap-browser.mjs` (`npm run parity:wrap`) on the five lab pages
  and the hostile-facts page that measured 380px at 375px, plus an adversarial
  page of long tokens in grids, row stacks and shrink-to-fit stacks, at 375,
  768 and 1280px: no horizontal overflow and no mid-word break in a word that
  fits its track (13 such breaks with the 0.14.0 rule; 0 now). `--rules=0.14`
  and `--rules=none` reproduce the regression and the original 380px page.
  Every page's stylesheet changes in that one rule plus one new rule, so the
  frozen hashes in `parity/legacy-css-sha256.json` were re-pinned after
  checking each document's new CSS, with the old rule put back, still hashes
  to its old value. Byte-identical to `particle-academy/fancy-cms` (shared
  `tests/fixtures/text-wrap.json`, new `parity/canonical-long-tokens.json`).
  Consumers do nothing, but upgrade `fancy-cms` alongside: markup rendered by
  one and hydrated by an older other differs by the new attribute.
- **KPI values and leaderboard labels no longer break mid-word** (same defect,
  in the infographic stylesheet since 0.14.0). Both had `overflow-wrap:
  anywhere`, and the leaderboard label `min-width: 0`, so in narrow grid
  columns "$1,200,000" broke as "$1,200,0/00" and leaderboard labels letter by
  letter ("R/otterdam"). Both now get `break-word`; a value or label holding a
  long token is marked `data-cms-wrap="anywhere"` and keeps `anywhere`. New
  `parity/text-wrap/kpi-grid.json` browser fixture (two columns at 375px, four
  from 768px, a leaderboard beside a KPI): 0 overflow and 0 mid-word breaks at
  375, 768 and 1280px (6 with the 0.14.0 rules). Byte-identical to
  `particle-academy/fancy-cms` (shared `tests/fixtures/infographics.json`).

## [0.14.0] - 2026-11-12

**BREAKING only if your documents already use a node type named `chart`,
`kpi`, `table` or `leaderboard`** for something of your own: those names are
now built-in node types. Rename yours (a namespaced island such as `kit:Chart`
is the intended shape) and nothing else changes. Everyone else: nothing to do;
every new prop below is opt-in. The same holds for `input`.

**BREAKING for server-rendered hosts: `CmsPage` and `CmsRegion` no longer put
a `<style>` in the page's markup** (it sat inside the host's `<div>`, which is
invalid HTML: lab finding K20). In the browser they keep the stylesheet in
`document.head` as before, so a client-only host does nothing. **A host that
server-renders must put the CSS in its `<head>`, or the first paint is
unstyled until hydration:** under Inertia, `<Head>{cmsHeadStyle(doc)}</Head>`
with `includeStyles={false}`; elsewhere, `cmsStyleTag(doc)` in the head
template. A PHP host already does this with `PageRenderer::render()['css']`,
now also as `PageRenderer::styleTag($doc, $css)`.

### Added

- **Page inputs** (phase 2 of report dashboards): an `input` node with `kind`
  `period` (presets 7d, 30d, 90d, 12m unless it declares options), `daterange`
  (`{ from, to }` ISO dates), `person` (one person or team), `select` and
  `multiselect`. Each declares a `name`, a `default`, and literal options or
  options `$bind`-ed to a host list. Values are normalised identically in PHP
  and React: anything not an option, an impossible date or a reversed range
  falls back to the default. Server and first paint render native labelled
  controls, byte-identical to `particle-academy/fancy-cms` (shared spec
  `tests/fixtures/inputs.json`, 18 cases, also run through both engines by
  `parity/html.mjs`); in the browser the input island loads react-fancy's
  `Select`, `CheckboxGroup` and `DatePicker` as a separate chunk on the same
  element ids. In the island catalogue as `input`, so an agent can place it.
- `CmsPage` / `CmsRegion` take `inputs` (controlled), `defaultInputs`,
  `onInputsChange(values, name)` and `loadData(values, { signal, queries })`:
  a change re-requests the data context, the page keeps its data until the
  answer arrives, only the latest answer is drawn, and a failure keeps the
  current data with a warning.
- `pageInputs`, `inputValues`, `inputsFromQuery` and `inputsToQuery`: the
  values a URL asks for and back (`name=v`, `name[]=v`, `name[from]`/`name[to]`,
  RFC 3986 encoding, defaults left out), identical to `PageInputs` in PHP.
- **Charlotte's binding keys, carried natively.** `dataRequests()` returns a
  binding's `$params` and `$scope`; `dataQueries(doc, { inputs, data })`
  returns one request per distinct `(stream, alias, params, scope)`, keyed by
  the path's first segment (`<stream>` or `<stream>#<alias>`), with every
  `{ "$input": name }` filled from the page's current input values and the
  inputs each query reads. `loadData` receives these queries. fancy-cms never
  interprets a scope: the host applies it against the viewer. Shared spec
  `tests/fixtures/data-queries.json`, identical to `DataRequests::queries()`.
- `cmsStyleTag(doc)` (the `<style>` element as HTML), `cmsStyleText(doc)` (its
  text alone, for a host's own head API such as Inertia's `<Head><style>`) and
  `cmsHeadStyle(doc)` (`./react`) for the host's head; `useCmsHeadStyles(key, css)`
  is the browser half. All three head functions take the document, never raw CSS.
- **Infographic node kit**: `chart` (column, bar, line, pie, funnel), `kpi`
  (value, label, delta, trend; number / currency / percent), `table` (typed
  columns, sort, totals row) and `leaderboard` (ranked rows, ties share a
  rank). The page carries the shape and `{ $bind }`s the numbers from the
  host's data context, through the same resolver as every other prop, so a
  repeater scope or a live `$source` works unchanged. Missing or malformed data
  renders an empty state (`emptyText`), never an error. Server HTML is
  byte-identical to `particle-academy/fancy-cms`; both suites render the shared
  spec in `tests/fixtures/infographics.json`, and `parity/html.mjs` now also
  runs every case with its data through both engines.
- **The chart is a lazy island.** The server renders an accessible data table;
  in the browser the chart canvas (`@particle-academy/fancy-echarts`) loads as
  a separate chunk when a chart with data scrolls near the viewport, and the
  table stays for assistive technology and print. A page with no chart, or a
  chart with no data, never requests it. A failed load or a canvas that throws
  leaves the table and the rest of the page standing.
- **Island registry and catalogue.** `defineIsland` / `registerIslands` register
  a host's component node types (`kit:Tabs`, …), each with a JSON Schema for
  its props, an example, and `component` (server-rendered, hydrated) or `load`
  (browser-only, lazy, with a `fallback`). `CmsPage`, `CmsRegion` and
  `RenderNode` take `islands`; a registered type renders as an island without
  the document setting `island: true`. `islandCatalogue(islands)` serialises
  the catalogue for the server (`IslandCatalogue::merge()` in fancy-cms, which
  `cms_describe` returns). The infographic kit is the built-in entries, in
  `src/islands/catalogue.json`, shipped byte-identical in fancy-cms.
- **`dataRequests(doc)`**: every bound path a page reads, with the literal JSON
  Schema the catalogue declares for that prop. The seam where a host learns
  what data to supply, and where page inputs and a host data catalogue attach
  in later phases.
- Number formatting that both renderers share (`formatNumber`, `formatSpec`,
  `signedNumber`, `toNumber`): rounds half away from zero on decimal digits,
  not binary floats, and does not depend on the runtime's ICU.
- An infographic stylesheet block (light, dark via `.dark` /
  `[data-theme="dark"]`, and print), emitted only by documents that place an
  infographic node. Theme tokens: `--cms-color-positive`,
  `--cms-color-negative`, `--cms-color-primary` (each with `-dark`), and
  `--cms-chart-1` to `--cms-chart-6`.
- `CmsRegion` takes `data`, so bindings inside a region resolve.
- `@particle-academy/fancy-echarts` `>=6.3.0 <7.0.0` as an **optional** peer.
  Install it only if your pages place charts.

### Changed

- The CommonJS build is now code-split like the ESM build, so the chart
  island's `require` of fancy-echarts sits in a lazily imported chunk. Chunk
  file names under `dist/` changed; import paths did not.
- **Releases need a lab-run certificate.** `publish.yml` gains a read-only
  `lab-certificate` job that every publishing job needs: a tag is published only
  when the fancy-labs lab has certified that exact version and commit. Consumers
  do nothing; this changes how releases are cut, not what the package does.
- `INPUT_NAME_PATTERN` is `^[a-z][a-z0-9-]{0,47}$`, the grammar Charlotte checks
  `$input` references against, so every reference it accepts names a valid input.

### Fixed

- **A page with a chart scrolled sideways on a phone.** The chart's visually
  hidden data table took `width: 100%` from the chart table rule, which came
  after the screen-reader rule at the same (`:where`) specificity, so from its
  absolute position it spanned the viewport (measured on the lab's
  `report-dashboard-kit-v1` at 375 px: page width 394). It is 1px wide again.
  Unreleased phase-1 code; same fix in `particle-academy/fancy-cms`.
- **A long unbroken token scrolled the page sideways on a phone** (lab finding
  S11: hostile-facts measured 380 px wide at 375 px). The base stylesheet gives
  text-bearing nodes (headings, text, lists, links, callouts) `overflow-wrap:
  anywhere`. `anywhere`, not `break-word`, because only `anywhere` lowers a
  node's min-content width, which grid tracks and a flex item's automatic
  minimum are sized from; with `break-word` a URL in a grid cell still widened
  the page. Text that fits lays out exactly as before. Buttons keep their labels
  whole. A new `StyleProps.overflowWrap` (`normal` | `break-word` | `anywhere`)
  lets a document opt a node out or choose differently per breakpoint; any other
  value emits nothing. Every page's stylesheet gains this one rule, so the
  frozen CSS hashes in `parity/legacy-css-sha256.json` were re-pinned (each old
  document's CSS without the rule still hashes to its old value). Byte-identical
  to `particle-academy/fancy-cms` (shared `tests/fixtures/text-wrap.json`).
  Consumers do nothing.
- A binding path no longer reads through the prototype chain or an array's
  `length` (`{ $bind: "x.constructor" }` resolved to a function, and
  `list.length` to a number, where the PHP renderer read nothing). Paths now
  see only own properties and array indexes, as the PHP renderer always did.
- A node type that matches an `Object.prototype` name no longer picks up a
  "renderer" from the prototype.

### Security

- **No public function builds a `<style>` element from caller-supplied CSS**
  (CodeQL `js/html-constructed-from-input`, alert 3). `styleTagHtml(key, css)`,
  which earlier 0.14.0 work exported, is module-internal and was never
  published; `tests/public-exports.test.ts` fails if `.`, `./react` or
  `./editor` exports it (or the bare `styleText`). The head functions take a
  document: `cmsStyleTag(doc)`, `cmsStyleText(doc)` and `cmsHeadStyle(doc)`,
  which now renders `cmsStyleText`, so it writes the same bytes as `cmsStyleTag`.
  The CSS-text sanitiser is a single global replace of `<`, the shape CodeQL
  recognises as an HTML metacharacter escape, with the same output as before.
  Nothing to do as a consumer: nothing here was in a release.
- **The `<style>` element can no longer be closed early by its CSS.** It was
  written raw into `<style>…</style>`: a `</style><script>` in it ended the
  element. Every `<`
  that starts `</` or `<!` is now written as the CSS escape `\3C `
  (`styleText`, internal), so no `</style` in any case and no `<!--` reaches the HTML,
  and the CSS still means the same thing in a string, identifier, `url()` or
  comment. CSS from `emitDocCss` is unchanged byte for byte: the emitter already
  hex-escapes `<` in ids and drops any free-form value containing one.
  `PageRenderer::styleTag` in `particle-academy/fancy-cms` writes the same bytes
  (shared fixture `tests/fixtures/inputs.json`, `styleTagHostile`). Nothing to
  do as a consumer.
- **Number formatting is linear on long digit strings** (CodeQL
  `js/polynomial-redos`). Trimming trailing zeros used `/0+$/`, and thousands
  grouping a lookahead regex, both quadratic in the number of digits (100k
  digits: 5.6 s and 6.7 s). Both are loops now; output is unchanged. A finite
  number has at most about 330 digits, so a rendered page was never slow, but
  the helpers no longer depend on that bound.
- **Font `unicodeRange` parts are trimmed with a loop** (new internal
  `trimCssWhitespace`), not `/^[ \t\r\n\f]+|[ \t\r\n\f]+$/g`, whose unanchored
  tail is quadratic in a whitespace run (1M characters: 546 s). Same output;
  the input comes from the host's font resolver and is capped at 8192
  characters, so the exposure was small. PHP already used `trim()`.
- The href trim's PHP twin, `JsValue::trim` in `particle-academy/fancy-cms`,
  was a quadratic regex and is now a loop; this side uses the native
  `String.prototype.trim`, which was always linear. A new test pins the two to
  the same 25 code points.

## [0.13.1] - 2026-10-26

**Nothing to do:** documentation only.

### Added
- A webmaster guide, `agent-guide/webmaster.md`, shipped in the tarball: the
  authoring-side reference for building and publishing pages. It covers what
  the editor inspectors can and cannot edit, the Add-menu placeholders to
  replace, client-side image and font resolvers, strict-CSP rendering with
  `includeStyles={false}`, accessibility and responsive checks, pre-publish
  verification and current limitations. It pairs with the host guide in
  `particle-academy/fancy-cms`.

## [0.13.0] - 2026-10-26

**Nothing to do unless you opt in:** documents that keep string font tokens render byte-identically. To use a web font, pass a `fontResolver` that maps the reference to same-origin WOFF2 URLs you publish yourself; the renderer never fetches fonts or contacts Google.

### Added
- Structured `theme.font.<role>` references with a synchronous host `fontResolver`,
  manifest-derived families, same-origin WOFF2 `@font-face` output and explicit
  `FontResolutionException` reasons for missing or invalid fonts. Live output
  defaults to swap; trusted capture callers can select block. Page, region,
  node and editor surfaces validate fonts even when styles are supplied by the
  host. Legacy string tokens retain their exact output; PHP/JS parity covers
  both accepted and refused font metadata.
- Opt-in, unmodified Inter 4.1 variable normal/italic assets at
  `./fonts/inter/*`, including OFL licence, NOTICE and archive/file SHA256
  manifest. No automatic stylesheet, route, font request or new runtime dependency.

## [0.12.1] - 2026-10-26

### Fixed

- Native icons retain their 1em sizing and alignment under nonce-only Content
  Security Policy. Fixed wrapper declarations now live in the shared base
  stylesheet, and native rendering emits no generated inline style attributes.
  Nothing to do unless you relied on the inline style; the base stylesheet now
  carries it. PHP/React markup and CSS remain in parity.

## [0.12.0] - 2026-10-26

### Added

- Host-resolved responsive image assets via literal `props.asset` and the
  `imageResolver` prop, shared by page/region/node renderers and editor previews.
  Trusted intrinsic dimensions and declared variants/sizes match PHP byte for
  byte, including eager preload hints. Unknown or invalid assets stay inert
  without authored-URL fallback; legacy images without `asset` remain compatible.
- The inspector edits an asset handle through ordinary page operations. Public
  asset metadata types and a standalone CDN-manifest example are included;
  no new dependencies or application-specific storage are required.

## [0.11.0] - 2026-10-24

### Added

- Full Fancy Lucide 0.511.0 catalogue (1,803 names/aliases, 1,594 glyphs) and bounded
  `searchIcons(query,cursor)` for agent tools. Glyphs are separate opt-ins:
  `./icons/<name>` static modules, `./icons` async preloading and `./icons/all`.
  Renderer/editor `icons` maps keep the full SVG set out of core and allow
  synchronous, byte-identical SSR/hydration with selected glyphs. No new runtime
  dependency; react-fancy stays optional. Ships source version/content SHA256,
  Lucide ISC licence/NOTICE and offline generator/drift checks for both twins.

- Native `icon` leaf nodes with a closed catalogue, responsive token colour and
  font-size sizing, explicit decorative semantics and escaped accessible labels.
  Both editor inspectors expose catalogue choices and labelled controls; Add
  inserts a safe decorative icon through the existing operation spine.
- One generated SVG catalogue shared with fancy-cms and checked for drift;
  all-glyph HTML/CSS parity and valid/hostile operation parity, including wire
  undo when a meaningful edit first introduces an optional label.

### Changed

- Icon markup follows the Fancy Icon wrapper conventions, while rendering the
  shared static SVG data directly. It does not import react-fancy at runtime or
  use lazy icon lookup. The existing react-fancy peer stays optional; no new
  runtime dependency or entry-point migration is required.

### Security

- Literal decorative flags on frame/shape hide only passive artwork. Both
  reducers refuse meaningful subtree inserts/moves, action edits and unsafe prop merges;
  the renderer leaves malformed stored content visible. Validation is iterative
  and fresh per render, including CmsPage, CmsRegion and RenderNode. Wire undo
  restores the entire subtree when the optional flag was originally absent.
- **BREAKING for documents using `decorative` as unrelated metadata:** reserve
  this prop for frame/shape/icon and rename it on other node types. Documents
  without it need no change; react-fancy remains an optional peer.

- Both insertion and merged icon-prop edits refuse unknown names, SVG/path
  payloads, bindings, extra attributes and invalid accessibility combinations.
  Rejected edits leave the document and sequence unchanged. Icons are leaves;
  malformed direct rendering emits no glyph or meaningful-image role.
- **undici 7.30.1 in development** (was 7.30.0, through jsdom), clearing
  GHSA-xjj6-f33q-929c (HIGH: a malicious content-encoding response can crash
  Node's fetch). Test tooling only: nothing in the published package uses it,
  so **nothing to do** as a consumer.

## [0.10.0] - 2026-10-23

### Added

- `Editor` accepts controlled `value`, native-operation `onOp` and `disabled`
  props for server-owned shared documents. Local edits propose changes; only
  the next host value changes the controlled document. Incoming values preserve
  the selected handle and never echo through either callback. Local snapshot
  Undo/Redo is disabled in controlled mode to protect other writers' work.
  - Inspector fields keep a local draft, so typing survives server latency,
    including while `disabled` pauses structural edits and submissions. Drafts
    commit after 250 ms idle or on blur, one acknowledgement at a time, and
    wait for IME composition to finish.
  - When another writer changes the field being drafted, a save is rejected or
    never acknowledged, or the node is removed, the draft is kept and the
    inspector offers **Use server value** / **Keep draft**. Text is never
    silently lost or overwritten.
  - The host contract (compare-and-set, serialization, pending, unmount) is in
    the README. Nothing changes for an uncontrolled `Editor`.

### Fixed

- An uncontrolled `Editor` mounted under React StrictMode no longer emits an
  initial `onChange` before any edit.

### Security

- **vitest 4.1.12 in development** (was 4.1.11), clearing GHSA-qxg6-89mg-rqv8
  and GHSA-xp26-3454-mjgp in `@vitest/mocker`. Test tooling only: nothing in
  the published package changes, so **nothing to do** as a consumer.

## [0.9.0] - 2026-10-23

Released together with `particle-academy/fancy-cms` 0.5.0, whose PHP renderer
emits the same markup and CSS: all five canonical documents are byte-identical
in both `parity/run.mjs` (CSS) and `parity/html.mjs` (HTML).

Found by rendering the lab's reference page server-side and capturing it at
phone and desktop widths: browser-default margins stacked on top of every
layout's `gap`, buttons were underlined links, and the JS and PHP renderers
produced different markup because the JS one used inline style objects.

### Changed

- **BREAKING (markup + CSS): one fixed base stylesheet replaces inline styles.**
  `emitDocCss` now emits `BASE_CSS` first: it resets the margins of headings,
  paragraphs and lists, sets `box-sizing`, and styles buttons, callouts, code,
  dividers and images. Every rule is wrapped in `:where()`, is never more
  specific than a node's own `[data-cms="<id>"]` rule and comes before it, so
  whatever a node sets wins. Elements carry data attributes instead:
  - a `button` is ONE element, the `<a>` (or `<div>` without an href), with
    `data-cms-button="primary|outline|ghost"`; there is no inner `<span>`;
  - a `callout` is `data-cms-callout="info|success|warning|danger"` with its
    text directly inside;
  - an `image` keeps `<img>` and carries `data-cms-fit` when not `cover`;
  - `divider` and `code` render bare `<hr>` and `<pre><code>`.
  Buttons and callouts take `var(--cms-color-primary)` when the theme sets it.
  **What to do:** nothing, unless your CSS targeted the old inner
  `span[data-cms-button]` or your design relied on browser-default margins;
  set the margin on the node instead. Unknown variants fall back to the
  default rather than being written into the attribute.
- `emitDocCss` emits the base whenever a document has nodes or theme tokens,
  even if no node sets a style; an empty document still emits nothing.

### Fixed

- A node with no `props` or no `style` (a stored or legacy node) crashed both
  the renderer and the emitter, taking the whole page with it. Both now read
  nodes through `withNodeDefaults` (exported).
- A breakpoint named after an `Object.prototype` member (`constructor`, ...)
  made the emitter print a function into a media query; breakpoint and
  per-breakpoint lookups are now own-property only.
- An image with no `src` rendered `src=""`, which makes a browser request the
  page again; the attribute is now omitted.

### Added

- The parity runners call PHP without a shell (`FANCY_CMS_PHP` overrides the
  binary), so a fixture's filename can never be read as shell text.
- `parity/html.mjs`: the markup half of the parity gate. It renders every
  canonical document with `CmsPage` and with fancy-cms's PHP renderer and
  requires byte-identical HTML. `canonical-page-ledgerline.json` is the lab's
  premium reference page, so a real page is in the corpus.

## [0.8.0] - 2026-10-23

What a professional landing page needs from the renderer, found by mapping
the stack for the lab's website-builder agent.

### Changed

- **BREAKING (markup): the `[data-cms]` element is now the semantic element.**
  `heading` renders `<h1>`-`<h6>` (`props.level`, default 2), `text` renders
  `<p>`, `section` renders `<section>`, `button` and `link` with a safe `href`
  render `<a>`, and `list` renders `<ul>`/`<ol>`. Previously every node was a
  `<div>`. **What to do:** nothing, unless your own CSS targets
  `div[data-cms]` or `[data-cms] > a` (the inner `<a>` of a `link` is gone;
  the link IS the element now). Select by `[data-cms="<id>"]`, which is
  unchanged.
- **BREAKING (security, CSS): a style value that could escape its declaration
  is dropped.** A value containing `{`, `}` or `<`, or a `;` outside
  parentheses or quotes, emits nothing. **What to do:** nothing for any real
  colour, gradient, font stack or `url(data:...;base64,...)`, which all still
  pass. Only a value that was trying to close the rule changes.
- `direction`, `columns` and the new container knobs are read **per
  breakpoint**. A grid can now go 1 column -> 2 -> 3, and a stack column ->
  row. Base output is unchanged.

### Added

- Style properties: `paddingX` / `paddingY`, `marginX` (`"auto"` centres) /
  `marginY`, `maxWidth`, `minHeight`, `aspectRatio`, `sticky`, `zIndex`,
  `overflow`, `hidden` (per breakpoint), `textTransform`, `backgroundSize`,
  `backgroundPosition`, `wrap`, and `columnMin` for an auto-fit grid that is
  responsive with no breakpoints at all.
- **Theme tokens are emitted** as `:root { --cms-* }` custom properties
  (`theme.color.primary` -> `--cms-color-primary`), so styles can reference
  `var(--cms-color-primary)`.
- `props.as` on containers: `section`, `header`, `nav`, `main`, `footer`,
  `article`, `aside`, `div`. Anything else is ignored, never used as a tag.
- `list` element (`props.items`, `props.ordered`), and List in the editor's add menu.
- `props.anchor` on any node renders as its `id`, so an in-page link
  (`href="#pricing"`) has somewhere to land. Only a lowercase slug of up to 64
  characters is rendered (`ANCHOR_PATTERN`, `anchorFor` exported); anything
  else is ignored. The PHP renderer follows in fancy-cms 0.5.0.
- `image`: `props.fit` (`cover` default, `contain`, `fill`, `none`,
  `scale-down`) and `props.loading` (lazy by default).
- **`agent-guide/professional-pages.md`**, shipped in the tarball: how an agent
  builds a professional page with these primitives (the bar, scales, batching
  ops, deferring to a person's edits). It is what the lab's website-builder
  agent is measured with, so its numbers are tuned by lab passes, not by taste.
- `safeHref`, `elementFor`, `LANDMARK_TAGS` and `safeCssValue` are exported.
  Hrefs pass for relative URLs and `http`/`https`/`mailto`/`tel`; every other
  scheme (`javascript:`, `data:` ...) is dropped. External http(s) links get
  `rel="noopener noreferrer"`.
- **Security: nothing a document holds can escape the inline stylesheet.**
  Two routes carried raw strings into `<style>`. A node id went into
  `[data-cms="<id>"]` unescaped, so an id containing `</style><script>` ended
  the stylesheet and injected a script; ids now pass through `cssString`
  (`\` and `"` escaped, control characters and `<` as hex escapes), and the
  selector still matches the attribute. And `align`, `justify`, `direction`,
  `textAlign`, a Length's unit and the numeric fields were written without a
  check; now a Length needs a finite number and a known unit, a keyword must be
  on its allowlist, and a number must be finite, or the declaration is dropped.
  **Nothing to do:** every valid document emits the same CSS as before.
  `parity/canonical-doc-hostile.json` holds the PHP emitter to the same rules.
  Found by the PHP port's source review.
- **Security / Fixed: node ids and breakpoint names that are also
  `Object.prototype` names.** Ids arrive in ops, which an agent writes. The node
  map was read as a plain object, so `constructor`, `toString` and friends
  resolved to built-ins: inserting a node called `constructor` was refused as a
  duplicate, removing an absent `toString` "succeeded" and bumped `seq`, and a
  node called `__proto__` replaced the map's prototype instead of being added.
  Every lookup and write in the reducer, renderer, CSS emitter and migration now
  uses own properties only (`src/document/own.ts`). **Nothing to do:** a page
  whose ids are ordinary strings behaves exactly as before. Found by the PHP
  port, which has no prototype to see.
- **Fixed:** `reorder_roots` accepted a list that repeated a root as long as
  its length matched (`["s1","s1"]` for roots s1, s2), rewrote that root's key
  twice and left the other's alone, so the page order became arbitrary. It is
  now refused as not a permutation, like a list with an unknown id. Found while
  porting the reducer to PHP.
- Parity: `parity/run.mjs` checks every `parity/canonical*.json`;
  `canonical-doc-0.8.json` covers the new properties and the values that must
  be dropped.

### Fixed

- **`CHANGELOG.md` is now in the published tarball.** `files` did not whitelist it, so npm never shipped it — and this package puts breaking changes in MINOR releases and tells you in the README to read the entry before taking one. The instruction existed for the author, who has the file, and not for the consumer, who is the only one being instructed. Nothing for you to do; the file simply arrives from this release on.
- Dropped `docs` from `files`: it was declared and never existed, so the package claimed to ship it and did not.

### Security

- `source-map-js` is pinned forward to `^1.2.2` via `overrides`. Versions up to
  1.2.1 allow an event-loop denial of service through indexed source-map section
  offsets, and it arrives here transitively through the build toolchain.
  **Nothing for a consumer to do, and no runtime change**: an npm package does
  not ship a lockfile, so this governs builds OF this repo, not anything
  installed FROM it. Recorded rather than left silent because the override it
  sits beside — `shell-quote` `^1.9.0`, added for an earlier advisory — was
  carried with no note of why, and had drifted back inside the vulnerable range
  before anyone looked.
- **Dev toolchain only — no runtime change, nothing for consumers to do.** The
  lockfile now resolves `vite` 8.3.5 (was 8.3.0), whose bundled
  `launch-editor` fixes GHSA-587h-7wmj-h5pm (HIGH, `fs.existsSync()` check
  bypassable on Windows), GHSA-698v-4r3x-3vcv (`escapeCmdArgs()` omits `%`
  escaping on Windows) and GHSA-r825-w8mm-5pxw (editor CLI flag
  misinterpretation). `vite` is only reached through the test/dev toolchain
  and the published package does not ship our lockfile, so the exposure was
  this repo's own dev server.

## [0.7.1] — 2026-09-17

### Fixed

- **Malformed authored documents now render empty instead of throwing during
  React render.** `CmsPage` normalizes a missing, null, array, or otherwise
  invalid `nodes` map at its migration boundary, while direct `emitDocCss()`
  and `rootIds()` calls defensively return empty results. A bad agent-authored
  value can no longer unmount the host subtree around the CMS page.

  **What you must do:** nothing. Well-formed documents render unchanged; the
  fallback only applies when `nodes` is not a non-null object.

## [0.7.0] — 2026-08-09

### Added

- **`$source` on a binding — where its data comes from, in the Live Contract's
  vocabulary.** Story #171, AC2.

  ```ts
  { $bind: "products.0.name", $source: ["catalog", "products"] }
  ```

  `{ $bind: "profile.coins" }` is a path into whatever blob the host passes as
  `data`. It says nothing about which query produced that blob, so nothing could
  know what to re-render when the underlying data changed — a host wiring live
  data had to work it out per page, by hand.

  `$source` names it in the same `[namespace, resource, …]` shape
  `fancy-query`'s `liveKey()` produces and every backend twin declares its
  broadcast events against. This is exactly why the work was gated behind the
  Live Contract: had the substrate invented its own name for "where this data
  lives", that vocabulary would have been baked into every **saved document**.

  - `bindingSources(doc)` answers *what live queries does this page read?* —
    walking props and a repeater's `each`, which is the densest data dependency
    in the model.
  - A malformed `$source` reads as absent rather than throwing. Documents arrive
    from databases and from agents; a renderer that throws takes the page down.
  - Deliberately a plain array — structurally a TanStack `QueryKey` without the
    dependency, and it survives JSON.

  **What you must do:** nothing. `$source` is optional, and every document saved
  before this has none.

- **Asserts `fancy-doc-commons`' `CANONICAL_WALKS`** — the shared fixture
  `fancy-screens` asserts too, so both surfaces are checked against one tree
  rather than each being inspected separately (AC1).

### Changed

- `@particle-academy/fancy-doc-commons` to `>=0.4 <2.0`.

## [0.6.0] — 2026-08-09

### Changed

- **BREAKING — the `set_props` op is now `set_node_props`.**

  `@particle-academy/fancy-doc-commons`' `TreeOp` uses the same discriminator
  `t` and also had a `set_props` variant, with a byte-identical shape. So a
  stored `{ t: "set_props", id, patch }` was **valid under two vocabularies and
  reduced by two different reducers**, with nothing in the document able to say
  which one it meant. Now that `PageDoc` IS a `DocTree`, both reducers can
  plausibly be handed the same document.

  **What you must do:** if you emit this op directly, rename the tag. If you
  only use `Editor`, `EditablePage`, `Inspector` or `useEditor`, nothing — they
  emit it for you. Stored documents are unaffected: this is an op vocabulary,
  not a document field, so nothing persisted contains it.

  Every other variant was already disjoint (`insert_node` vs `insert`,
  `move_node` vs `move`), so closing the collision cost exactly one rename. The
  alternative on the table was a versioned envelope (`{v:"tree/1", t:…}`) on
  every op across the kit; that would have been the right answer if the overlap
  were wide, and it is one variant.

### Added

- A test asserting the two vocabularies stay **disjoint**, so the next
  collision fails the build rather than shipping. Keeping tag spaces disjoint
  is the cheap version of a versioned envelope — but only while something
  checks.

### Added

- The migration is now tested against a **real saved document** — the showcase's
  own CMS home page as it was actually persisted before 0.5.0, 62 nodes and
  seven sections, extracted from `px-ui-sandbox` at the commit before the
  migration landed. A hand-built fixture only contains the cases its author
  already thought of.

  That document's `sections` happens to agree with its order keys, because
  nobody ever reordered it — so a further test permutes `sections` and leaves
  the keys alone, which is exactly what the old `reorder_sections` op did, and
  asserts the migration recovers the dragged order.

## [0.5.1] — 2026-08-09

### Fixed

- **`NodeTransform` is exported from the `/editor` entry.** It appears in two of
  `EditablePage`'s props — `transforms?: Record<string, NodeTransform>` and
  `onNodeTransform?: (id, transform: NodeTransform) => void` — but had never
  been exported, so a consumer writing an `onNodeTransform` handler had no way
  to name its second argument. The showcase imported it anyway and carried a
  permanent type error in the app that exists to demonstrate this package.

  **What you must do:** nothing. This only adds an export.

  The gap was invisible from inside the package: it built and tested clean, and
  only a CONSUMER could discover it. There is now a type-only fixture
  (`tests/editor-exports.types.ts`) that imports every public prop type through
  the same barrel a consumer uses, so the next one fails the build here rather
  than in someone else's app.

### Added

- `tsconfig.test.json`, wired into `npm run lint`. `tests/` was excluded from
  type checking entirely, so test files were unchecked TypeScript — turning it
  on surfaced four real type errors that had been sitting in the suite.

## [0.5.0] — 2026-08-09

### Added

- `migrateDoc(doc)` / `migrateDocVerbose(doc)` / `needsMigration(doc)` — forward
  migration for documents saved before this release. Idempotent, and returns an
  already-migrated document by reference, so it is safe to call unconditionally
  on load. `migrateDocVerbose` additionally reports `danglingIds` (ids listed in
  `sections[]` with no matching node) and `unlistedRootIds` (roots the array
  never mentioned, which previously did not render at all).
- `rootIds(doc)` and `lastRootId(doc)` on `document/reduce` — the two things
  callers actually wanted from `doc.sections`.

### Changed

- **BREAKING — `PageDoc.sections[]` is gone; roots are ordered by their `order`
  key like every other sibling group.** `PageDoc` is now a `DocTree` from
  `@particle-academy/fancy-doc-commons`, so `childrenOf`, `roots` and
  `descendantsOf` from that package work on a CMS document directly.

  **What you must do:**

  - **Reading `doc.sections`** → use `rootIds(doc)`.
  - **Emitting the `reorder_sections` op** → it is now `reorder_roots`, and it
    rewrites the roots' `order` keys rather than permuting an array. The payload
    shape (`{ t, order: NodeId[] }`) is unchanged.
  - **Loading documents you persisted before this release** → nothing, if you
    go through `CmsPage` or `initEditor`; both migrate on the way in. If you
    read a stored document yourself — to index it, diff it, or render it on a
    server — call `migrateDoc` first.

  This one genuinely bites, so it is worth being precise about why: the old
  `reorder_sections` permuted `sections[]` and left every node's `order` key
  untouched. On any page whose sections were ever dragged into a new order, the
  keys are stale and the array is the **only** record of the real order. So a
  consumer who drops the array and falls back to the keys does not lose a
  redundant field — that page silently reverts to the order it was first
  authored in. Nothing throws, nothing logs, and the layout is wrong. That is
  the case `migrateDoc` exists for, and the reason both entry points call it
  for you.

- Top-level order used to live in its own array while every other level used
  fractional keys — two ordering mechanisms that could disagree. A node could be
  a root by `parent === null` and absent from `sections[]`, and then simply not
  render. That is now unrepresentable.

### Removed

- **BREAKING — `src/document/fractional.ts` is deleted.** `keyBetween` is still
  exported from the package root, now re-exported from
  `@particle-academy/fancy-doc-commons` (which also exports it as
  `fractionalKey`).

  **What you must do:** if you imported `keyBetween` from the package root,
  nothing — it is the same function and produces byte-identical keys, which the
  test suite pins against golden values captured from the deleted
  implementation. If you deep-imported `@particle-academy/fancy-cms-ui/dist/document/fractional`,
  import from the package root instead.

## [0.4.0] — 2026-08-07

### Changed

- **BREAKING — Node 18 is no longer supported.** `engines.node` moves from `>=18` to `>=22`.

  **What you must do:** on Node 22 or newer, nothing. Note npm only *warns* on an `engines` mismatch while **pnpm fails the install**, so this surfaces differently depending on your package manager. Node 18 is end-of-life and 20 is maintenance-only.

- **BREAKING — React 18 is no longer supported.** `peerDependencies.react` / `react-dom` are now `^19.0.0`.

  **What you must do:** on React 19, nothing. On React 18, stay on the previous release, or upgrade your app to 19 first.

  React 18 support was a claim nothing tested — every build and test in this package ran against 19, so the 18 half of the old range was never executed. An untested compatibility claim is worse than an absent one, because it reads as support.

### Why

These are the kit 0.5 platform floors, applied across every package at once so a consumer never has to resolve a mix. **No API changed, nothing was removed, nothing was renamed** — only what the package requires.

## [0.3.1] — 2026-07-27

### Fixed

- **`Inspector`'s labels were attached to nothing.** Every one was a plain
  sibling of its control — `<label>Background</label><input/>` — so clicking a
  label focused nothing and a screen reader announced the style panel as a
  column of unlabelled boxes.

  Worth distinguishing: `NodeInspector`'s labels **wrap** their inputs, which
  associates them implicitly and was always correct. This was seven fields in
  one file, not a package-wide defect.

  Each control now has an `id` its label points at, plus a `data-cms-field`
  handle keyed by the field — the stable identity the Human+ contract asks for,
  so an agent addresses a field by name instead of guessing at the DOM.

- **The element palette was hardcoded dark inside a light-themed host.** The
  editor ships a `--fcms-*` light/dark token layer and then set
  `background: "#0b1220"`, `color: "#e2e8f0"` and a slate border directly, so a
  host on the light theme got a permanently dark flyout. The overlay's selection
  outlines, the drop hint and several `NodeInspector` colours bypassed the layer
  the same way.

  All of them now resolve through `--fcms-*` **with the previous values as
  fallbacks**, so default rendering is unchanged and only a host that themes the
  editor sees a difference. `--fcms-drop` and `--fcms-danger` were added to the
  light and dark blocks, since a token nothing defines cannot be themed from one
  place.

  **Nothing to do.** No prop or markup changed.

### Changed

- **A stale note in `Editor.tsx` said the chrome "graduates to react-fancy
  next".** It dates from the Phase 0+1 commit and the `--fcms-*` token layer
  landed three weeks after it, superseding it — react-fancy's primitives are
  hardcoded Tailwind palette classes that read no custom properties, so adopting
  them would ignore `--fcms-accent` and strand a themed host with a half-themed
  editor. The comment now records why the chrome stays plain markup, and that
  the old plan is no longer the plan. It is the kind of note that gets acted on
  long after it stopped being true.

### Added

- **11 tests** covering label association, the field handles, per-instance ids,
  the select → deselect → reselect transition, and that every `--fcms-*` token
  referenced anywhere is actually defined. Ten of them fail against the previous
  code.

## 0.1.1 — 2026-07-06

### Fixed
- **`Editor`: the notify effect no longer depends on the `onChange` prop's
  identity** (#1). The latest `onChange` is held in a ref (synced in an effect)
  and the notify effect depends only on the document — so a consumer passing an
  inline closure that also sets state (the most natural usage) can no longer
  loop the notify (notify → setState → render → new closure identity → effect
  re-fires → notify → …; 91k fires observed for one op). Each op now notifies
  exactly once, guarded by a regression test.
- The same hygiene applied to `EditablePage`'s `onSelect` notify and
  `onProgress` scroll-reporting effects — the identical latent loop class.

## 0.1.0 — 2026-07-05

First beta. The editor (`Editor`, `EditablePage`, `Canvas`, `LayersPanel`,
inspectors, `useEditor` + snapshot undo/redo) and the isomorphic renderer
(`CmsPage`, `CmsRegion`) exported from the main entry, over the Stages document
model, the `PageOp` op-spine, and the JS style→CSS emitter (byte-parity with the
PHP emitter in `particle-academy/fancy-cms`).
