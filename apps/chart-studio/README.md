# Chart Studio

A demo app for [Mito Forms](../../README.md). **[Try it live](https://mito-chart-studio.vercel.app)**. A model emits a [Vega-Lite](https://vega.github.io/vega-lite/) spec; Mito Forms gives you real controls over it.

Ask for a chart in plain language, then adjust it by moving controls instead of asking again. Above the chart sits a strip of filters the model chose for the dataset, which you narrow by brushing a histogram or ticking values.

## Why it exists

Chat is a good way to say what you want and a poor way to say how much. "A slightly darker blue", "cut the y-axis at 45", "a bit wider" — you can type those, but you cannot land them; you iterate toward an approximation. And a text box never tells you that faceting was available in the first place.

So this app splits the work:

> **Language for intent. Controls for parameters.**

The model picks the chart. You adjust it. Nothing in the panel costs a round trip, a token, or a chance that the model quietly changes something else while it is in there.

The second half matters as much as the first. When you re-prompt, the model regenerates the whole spec and may drop a choice you had already settled. When you move a control, exactly one thing changes.

## Run it

From the repository root:

```bash
pnpm install
pnpm --filter @mito-forms/chart-studio dev
```

The app runs on <http://localhost:5183>.

### Without an API key

```bash
echo 'CHART_STUDIO_MODEL=fake' > apps/chart-studio/.env.local
```

A stand-in model that understands mark names (`bar`, `line`, `area`, `point`), `heatmap`, `map`, `sankey`, `control` (fills the contextual editor), and `filter`, which sends a filter panel for the first number and category columns. Three phrases exercise the error paths: `broken` sends an invalid spec and repairs it on retry, `hopeless` fails both times, and `bad filter` sends a panel with an unknown component and repairs it. The whole turn pipeline — validation, repair, hand-edit enforcement, failure logging — runs with no credentials and no cost.

### With a real model

```bash
# apps/chart-studio/.env.local
ANTHROPIC_API_KEY=sk-ant-...
CHART_STUDIO_MODEL=claude-opus-5-5   # optional; this is the default
```

The key is read by the Vite dev server and never reaches the browser.

## The division of labour

The interesting design decision in this app, and the reason it needs a declarative runtime rather than a settings panel:

**The runtime owns the chart controls.** Which knobs a chart has follows from the Vega-Lite grammar — finite, knowable, the same for every dataset. So they are authored once as a single declaration, and each control carries a JMESPath condition evaluated against the current spec:

| Control | Appears when |
| :------ | :----------- |
| `stack` | the mark is stackable and a colour field is bound |
| `size` | the mark is point-like and size is unbound |
| `interpolate` | the mark is a line or an area |
| `aggregate` | one axis is a category, a date or binned ranges and the other is a number |
| `timeUnit` | the x encoding is temporal, or its column is a date |
| `binXStep` | x holds a numeric column and binning is on (likewise for y and colour) |
| `facetColumns` | a facet field is bound |

The mark is one of point, bar, line, area or heatmap. A heatmap is Vega-Lite's `rect` mark with a category, a date unit or ranges of a number on each axis and a count or a summarised number on colour, so on a heatmap `aggregate` applies to the colour. Switching into or out of one by hand rearranges the channels to suit: the number a bar chart measured becomes the colour, and back.

Switch the mark from bar to line and the panel reshapes itself. Nobody regenerated it — the conditions re-evaluated. A fieldset whose controls are all conditional disappears entirely when none of them applies.

**The model owns the spec.** It decides what the chart should be. It never writes a predicate while you drag something.

**The model authors a second editor, organised by the chart on screen.** The left column has two tabs. The *Full editor* is the declaration above with every option there is, the option library included, under fixed headings, always: nothing the contextual editor can show is missing from it. The *Contextual editor* is the short one, scoped to the chart on screen. It is there as soon as a dataset opens, built by rule until the model reshapes it, and holds one section per element of the current chart (X axis, Y axis, Colour, Size, the marks), each with the options for that element, plus two or three charts worth looking at next. The model composes it from a catalog of controls by name; the app checks it and builds a second mito-forms declaration from it. See [The contextual editor](#the-contextual-editor).

**The model designs the filters.** Which columns are worth filtering depends on the dataset, so here the split goes the other way: the model picks the filters and lays out the panel, and the app only draws it. See [Filters](#filters).

## How it is put together

```
src/
  spec/          the Vega-Lite spec — the single source of truth
  data/          dataset loading and column-schema derivation
  controls/      the control list, the declaration built from it, the component registry
  filters/       the filter data model, applying it to rows, the checks on a panel from the model
  a2ui/          the A2UI surface for the filter strip, and the catalog gallery at /?a2ui
  agent/         the wire protocol, validation, hand-edit enforcement, the failure log
  components/    chart view, agent panel, spec panel
server/          the agent function, its prompt and tool schema, the offline stand-in
api/             the Vercel Function entry for the agent function
```

**One state object: the spec.** The chart is `vegaEmbed(spec)`. The control panel is a Mito Forms declaration rendered *over* the spec — it reads its values from the spec on every render and writes patches back. It holds no copy of its own, so the controls and the chart cannot drift apart.

Controls that map cleanly to a spec path are emitted as plain declared fields with a `dataPath`; Mito Forms reads and writes them with no code. Only the ones with real logic get a `value` function and a share of the fieldset's reducer.

**The server function is a plain `Request -> Response` handler** with no state. It runs as Vite middleware in development and unchanged on any serverless host. It owns the prompt, the tool schema, the model choice and the key.

## The flow

How the control panel is generated, how a value you set reaches the chart, and where the agent comes in:

```mermaid
flowchart TD
    rows[("Dataset rows")] --> schema["Column schema<br/>deriveSchema"]
    schema --> controls["Control list<br/>buildControls"]
    controls --> decl["Mito Forms declaration<br/>buildDeclaration"]

    spec{{"Vega-Lite spec<br/>the single source of truth"}}

    decl --> editor["FormEditor<br/>the control panel"]
    schema -. "column options" .-> editor
    spec -- "field values and<br/>render conditions" --> editor
    editor -- "you move a control:<br/>dataPath write or reducer" --> edit["handleEdit<br/>records the edited path"]
    edit --> spec

    spec --> chart["Chart<br/>vegaEmbed"]
    rows --> chart

    you(["You type a request"]) --> turn["Agent turn"]
    edit -. "mark switched" .-> turn
    spec -- "current spec and<br/>hand-edited paths" --> turn
    schema -- "column summary,<br/>never the rows" --> turn
    turn -- "validated spec,<br/>hand edits enforced" --> spec
```

The declaration is built once per dataset, from the column schema. After that nothing regenerates it: every change, yours or the model's, lands in the spec, and the panel re-reads its values and re-evaluates its conditions from there.

## Filters

A collapsible strip above the chart holds one filter per column: a histogram over a two-thumb slider for numbers and dates, a dropdown with a tick per value for categories. Editing one filters the chart's rows at once, with no agent turn.

The strip is an [A2UI](https://a2ui.org) v1.0 surface drawn with [`@mito-forms/a2ui-catalog`](../../libs/a2ui-catalog), not a Mito Forms declaration:

1. The browser tells the agent which catalog it can render: the catalog id and a compact reference built from `catalog.json`.
2. The model calls `set_filters` with `createSurface`, `updateDataModel` and `updateComponents` messages for the surface `filters`.
3. The browser validates them with strict A2UI validation, then checks that the data model is a set of filters for this dataset and that every filter has an input bound to it. A rejected panel goes back to the model once.
4. Edits land in the surface's data model. The panel and its values are kept per dataset across reloads.

The model designs the panel. The app fixes only the data model at `/filters`: `range` on numbers, `dateRange` on dates (whole days) and `oneOf` on categories. It also supplies the histogram bin counts.

- A filter at its column's full range, or with every value ticked, counts as off, so a freshly opened panel drops no rows. **Show all rows** opens every filter back up.
- **＋ Add filter** adds your own filter on a column you pick, with no agent turn.
- The × on a filter's title removes it, also with no agent turn.
- The model's filters carry a "set by model" mark, as the chart controls do. Editing one makes it yours and the mark goes. Each turn tells the model which filters are yours, with a rule to keep them unless the request says otherwise.

Rows are filtered in the browser before they reach the chart, so the spec stays free of filter transforms and "Show spec" does not show the filters.

The catalog's sample surface, with every component, renders at `/?a2ui`.

## The contextual editor

`set_chart` takes two optional lists, `panel` and `suggestions`. Both are plain data:

```json
{
  "panel": [
    { "element": "x", "rows": [{ "use": "xField" }, { "use": "binX" }, { "use": "xScale" }, { "use": "xLabelAngle" }] },
    { "element": "size", "rows": [{ "use": "sizeField" }, { "use": "sizeRangeMax" }, { "use": "sizeGrowth" }] },
    { "element": "other", "title": "Legend text", "open": false, "rows": [
      { "label": "Label size", "path": "config.legend.labelFontSize", "type": "slider", "min": 8, "max": 18, "step": 1 }
    ] }
  ],
  "suggestions": [{ "label": "Weight by origin", "prompt": "Show average weight by origin as bars" }]
}
```

- **Sections follow the chart.** A section is for one element: `chart`, `x`, `y`, `color`, `size`, `marks`, or `other` with a title of the model's own. The app titles it from the element and the column bound to it ("X axis · Horsepower"). Elements the chart lacks get no section, which is what keeps the editor scoped.
- **The panel is the whole editor.** Each `set_chart` that carries one replaces what was there. A turn without one leaves the editor as it is.
- **Rows come from a catalog.** `{"use": name}` names a control the app already has: one of the full editor's, or one from the option library (`src/controls/library.ts`), about thirty options the full editor does not carry, such as bubble size range and growth, label angle, number and date formats, grid lines, legend titles, point shape, line style and bar spacing. Each is authored once with its label, input, range and condition, so the model chooses controls and does not design them.
- **Described rows are the escape hatch.** For anything the catalog lacks, the model gives a label, a dotted path under `mark`, `encoding` or `config`, and an input type (`slider`, `number`, `switch`, `select` with `options`, `text`). It becomes a field with a `dataPath`.
- **Checks.** An unknown name, a malformed path or a described row aimed at chart structure (a channel's field, type, aggregate, bin or time unit) is left out, and the turn says why. A described row over a path the catalog already handles is swapped for that control. A control appears once. At most 8 sections of 20 rows.
- **Conditions come from the app, not the model.** A catalog control keeps its own condition; a described one under `encoding.<channel>` shows only while that channel is in use. A section whose rows are all hidden disappears.
- **When the model is not asked.** Opening a dataset runs no turn, so the app builds the first editor by rule for the chart on screen. Changing the chart by hand runs no turn either, so the app extends the editor by the same rule (`src/controls/panelBaseline.ts`): it adds the sections and rows the new chart calls for and takes nothing away. A note says so, and the model is told to replace it on its next turn.
- **More options.** Each section first shows the options that shape the chart (column, grouping, aggregate, scale) and keeps the finishing ones (limits, label angle, formats, grid lines, legend text) behind a "More options" switch. Which is which is a list in the app (`ADVANCED` in `src/controls/panelBaseline.ts`), not the model's call. An option that you or the model has set stays in sight whatever the switch says, and described rows are never held back.
- **Suggestions** are buttons in the agent panel, above the message box, under "Look at next". Pressing one sends its prompt as your next request.
- **They are yours afterwards.** Rows carry the "set by model" dot until you change them. A row or a whole section can be taken out with the × that appears on hover, and the chart keeps its values. The editor is kept per dataset across reloads.

The offline stand-in fills the editor when you type `control`.

## Maps

A dataset gets a **Map** mark only when one of its columns names places. When a dataset loads, each text column is checked against two tables in `src/data/geo.ts`: US states (names and postal abbreviations) and countries. A column counts when at least 70% of its distinct values are in a table. Of the bundled datasets that is `birdstrikes.csv` (`Origin State`) and `gapminder.json` (`country`); for the others the Map button is not drawn, the model is not told a map is possible, and a `geoshape` spec is rejected.

In the stored spec a map is two channels: `encoding.detail` is the place column and `encoding.color` is the number each place is shaded by, a count of rows or an aggregated column.

```json
{ "mark": { "type": "geoshape" },
  "encoding": {
    "detail": { "field": "Origin State", "type": "nominal" },
    "color": { "aggregate": "count", "type": "quantitative" } } }
```

The app adds the rest when it renders (`src/spec/mapRender.ts`): the outlines from `vega-datasets`, the projection, and the join from each outline to the rows summarised per place. Places the rows do not mention are drawn in grey. It is the one chart drawn in layers, and the layers are the app's; what the model writes stays a single view.

Switching to Map by hand keeps what the chart was measuring and puts the dataset's place column in; switching away puts the places on the x axis. The contextual editor gets a Map section in place of the axis sections.

Not covered: points placed by latitude and longitude, and regions other than US states and countries.


## Sankey

A dataset gets a **Sankey** mark only when at least two of its columns can be stages: category columns with 2 to 40 distinct values. Rows flow left to right through two to four of them, and a band's thickness is how many rows take that path, or a number summarised over those rows: the Band size column and its Aggregate (sum, mean, median, min, max) are separate options.

Vega-Lite has no Sankey mark, so this is the one place the stored spec goes beyond Vega-Lite. Everything particular to it sits on the mark, and `encoding.size` says what a band measures:

```json
{ "mark": { "type": "sankey", "stages": ["Wildlife Size", "Phase of flight", "Effect Amount of damage"] },
  "encoding": { "size": { "aggregate": "count", "type": "quantitative" } } }
```

It is still drawn by Vega-Lite. The app summarises the rows into flows (`src/spec/sankey.ts`), keeps each stage's largest values and merges the rest into "Other", lets `d3-sankey` work out where nodes and bands go, and writes a layered Vega-Lite spec from the result (`src/spec/sankeyRender.ts`): a rectangle per node, an area per band, a text per label, in the layout's own coordinates with the axes off. As with maps, the layers are the app's; what is stored, and what the model writes, is one mark.

The validator checks a Sankey by its own rules (stages are real stage columns, `encoding.size` is a count or an aggregated number, nothing else is encoded) in place of the Vega-Lite schema, then compiles and runs the drawing like any other chart. Switching to Sankey by hand turns the category columns already on the chart into stages; switching away puts the first stage on x, the band size on y and the second stage on colour. While the chart is a Sankey the editors show its own options (stages, band size, values per stage, colours, band opacity, labels, node width and spacing) and hide the ones for axes and legends. Flows run one way and cannot loop, and edge tables with source, target and value columns are not supported.

## The agent contract

Two tools. `set_filters` is described [above](#filters). `set_chart` takes a complete spec, a one-line summary for the user, and a list of declared overrides. The model receives a summary of each column (type, distinct count, range, missing count and five sample values) — never the rows — plus the current spec, the paths you have edited by hand, and a condensed log of earlier turns. Only the current spec travels, so a long conversation does not grow the request.

Three things can start a turn besides typing:

- **`suggest`** — a dataset opened for the first time asks for a good starting chart and three to five filters, all wide open. Asked once per dataset.
- **`mark_switch`** — you changed the mark in the controls, and the model is asked to rearrange the encodings to suit.
- **`fix`** — "Fix this chart": the model is asked to find what is wrong and correct it.

### Hand edits are enforced, not requested

A value you set by hand stays as it is unless the model lists that path in `overrides` with a reason you can read. Anything changed silently is **put back** before the spec reaches the chart, and the silent change is written to the failure log.

One exception: if putting the values back leaves a spec that no longer validates, the model's version is kept and the turn says plainly which hand edits it took over.

Some paths are locked even against a declared override — the choice you made in the same gesture that started the turn, such as the mark you just switched to.

### Validation and repair

Model output is normalised (runtime keys dropped, `mark` coerced to object form), then checked in stages before it touches the view: single-view with no filter transforms, every encoded field a real column, valid against the Vega-Lite schema, compiles, and draws at least one mark for the dataset. On failure the errors go back to the model once, for one repair attempt. If the repair fails too, the chart is left exactly as it was.

One turn, end to end:

```mermaid
sequenceDiagram
    participant B as Browser
    participant F as Agent function
    participant M as Model

    B->>F: column summary, current spec, edited paths, turn log, request
    F->>M: prompt and the set_chart tool
    M-->>F: set_chart(spec, summary, overrides)
    F-->>B: proposed spec
    Note over B: validate

    opt spec rejected
        B->>F: the same request, plus the rejected spec and its errors
        F->>M: one repair attempt
        M-->>F: set_chart(spec, summary, overrides)
        F-->>B: repaired spec
        Note over B: validate again
    end

    alt spec is valid
        Note over B: enforce hand edits, undo undeclared changes
        Note over B: spec applied, chart and controls re-read it
    else still invalid
        Note over B: chart left as it was, failure logged
    end
```

## The failure log

The most useful output of this demo is the list of things the model got wrong, so it is captured rather than remembered:

| Kind | Meaning |
| :--- | :------ |
| `spec_rejected` | a spec failed validation and went back for repair |
| `repair_failed` | the repair failed too; the chart was left alone |
| `undeclared_override` | the model changed a hand-edited value without declaring it |
| `request_failed` | the turn produced no answer |
| `filters_rejected` | a filter panel failed validation and went back for repair |
| `filter_repair_failed` | the repaired panel failed too; no panel was shown |

Entries go to `localStorage` and, in development, append to `failure-log.jsonl` next to the app.

## Datasets

Fourteen from [`vega-datasets`](https://github.com/vega/vega-datasets), each exercising something different:

| Dataset | What it is for |
| :------ | :------------- |
| `cars.json` | the canonical one — mixed types, a long-tailed numeric, a three-value categorical |
| `penguins.json` | a clean scatter with three species; the happy path |
| `seattle-weather.csv` | temporal data, which forces time-unit and date-sort controls |
| `movies.json` | messy — nulls and a high-cardinality title column |
| `gapminder.json` | countries every five years: population, life expectancy, fertility |
| `stocks.csv` | monthly share prices of five companies; a multi-series line |
| `birdstrikes.csv` | ten thousand rows with a date and several category columns; good for trying filters |
| `disasters.csv` | deaths by kind and year; includes an "All natural disasters" total, so summing every kind double-counts |
| `unemployment-across-industries.json` | monthly counts by industry; a stacked area |
| `income.json` | share of households per income group, by US state; a map by state and a Sankey from region to income group |
| `gapminder-health-income.csv` | income, health and population for 187 countries; a world map |
| `airports.csv` | 3,376 US airports with their state; a map of counts by state |
| `la-riots.csv` | 63 deaths in the 1992 Los Angeles riots, by type, race and gender; a Sankey across category columns |
| `barley.json` | barley yields by variety, site and year; a Sankey sized by a summed measure |

Each dataset keeps its own chart, conversation and filters in `localStorage`, so a reload brings back the chart the conversation was about. **Start over**, beside the dataset picker, forgets all three for that dataset and lets the agent set it up again.

## Deploying

The agent function is host-agnostic: a `Request -> Response` handler with no Node built-ins in its path. The page calls it at `/api/agent` on its own origin.

### Vercel

The app is set up to deploy as one Vercel project that serves both the page and the function. `vercel.json` holds the build settings and `api/agent.ts` exposes the handler as a Vercel Function.

1. Import the repository in Vercel and set the project's **Root Directory** to `apps/chart-studio`.
2. Add the environment variable `ANTHROPIC_API_KEY`, and optionally `CHART_STUDIO_MODEL` and `CHART_STUDIO_ACCESS_CODES`.
3. Deploy. Pushes to the production branch redeploy.

The deployed endpoint is public and spends your key. Before sharing the link, put a spending limit on the key, add a rate-limit rule on `/api/agent` in the project's firewall settings, and turn on the access code below.

### Access code

Set `CHART_STUDIO_ACCESS_CODES` to one or more codes separated by commas, and redeploy:

```bash
CHART_STUDIO_ACCESS_CODES=long-random-code-1,long-random-code-2
```

With it set, the page stays public and the chart editor works for anyone, but `/api/agent` answers `401` to a request without one of the codes, before it reads the request or touches the key. The agent panel shows a box for the code in place of the message box; an accepted code is kept in that browser's `localStorage` and sent in the `x-access-code` header. Remove a code from the list to shut out whoever has it.

Without the variable the agent is open to everyone, which is what local development wants. The codes are shared secrets, not accounts: use long random ones, and give each group its own so one can be withdrawn.

### Elsewhere

Point a serverless route at `/api/agent` to `handleAgentRequest` from `server/agent.ts`, pass the same environment variables, and serve the Vite build as static files.

## Not here

Filters on category columns with more than 24 distinct values, typing a date, histograms that follow the other filters. Persistence beyond the browser, accounts, sharing, multiple charts at once, export beyond copying the spec, a mobile layout. This is a demonstration of an idea, not a product.

## Licence

MIT, as the rest of the repository.
