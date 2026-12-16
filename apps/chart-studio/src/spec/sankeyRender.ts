import { sankey, sankeyJustify } from 'd3-sankey';
import type { Row } from '../data/schema';
import { flowTitle, sankeyFlows } from './sankey';
import type { Spec } from './spec';

/** The layout is worked out on this canvas; Vega-Lite then scales it to whatever room there is. */
const WIDTH = 1000;
const HEIGHT = 600;
/** Points along a band. Enough for the curve to look smooth at any size. */
const STEPS = 24;
const NODE_COLOR = '#334155';

type LaidNode = { id: string; stage: number; name: string; value?: number; x0?: number; x1?: number; y0?: number; y1?: number };
type LaidLink = { source: LaidNode; target: LaidNode; value: number; width?: number; y0?: number; y1?: number };

const ease = (t: number) => t * t * (3 - 2 * t);

/**
 * The Vega-Lite a Sankey is drawn from. Vega-Lite has no such mark, so the app lays the diagram
 * out (d3-sankey decides where nodes and bands go) and hands Vega-Lite plain shapes: a rectangle
 * per node, an area per band, a text per label, all in the layout's own coordinates with the axes
 * switched off. Like a map, the layers are the app's; the stored spec stays one mark.
 */
export function sankeyRenderSpec(spec: Spec, rows: Row[]): Record<string, unknown> {
  const flows = sankeyFlows(spec, rows);
  const X = { type: 'quantitative', scale: { domain: [0, WIDTH], nice: false, zero: false }, axis: null };
  const Y = { type: 'quantitative', scale: { domain: [0, HEIGHT], reverse: true, nice: false, zero: false }, axis: null };
  if (flows.links.length === 0) {
    // Nothing flows (no rows in view, or fewer than two stages): an empty view, not an error.
    return { layer: [{ data: { values: [] }, mark: { type: 'rect' }, encoding: { x: { field: 'x', ...X }, y: { field: 'y', ...Y } } }] };
  }

  const nodeWidth = Number(spec.mark.nodeWidth) || 14;
  const nodePadding = Number(spec.mark.nodePadding) || 12;
  const graph = sankey<LaidNode, LaidLink>()
    .nodeId(node => node.id)
    .nodeAlign(sankeyJustify)
    .nodeWidth(nodeWidth)
    .nodePadding(nodePadding)
    .extent([
      [0, 0],
      [WIDTH, HEIGHT],
    ])({
    nodes: flows.nodes.map(node => ({ ...node })),
    links: flows.links.map(link => ({ ...link })) as unknown as LaidLink[],
  });

  const last = flows.stages.length - 1;
  const nodes = graph.nodes.map(node => ({
    name: node.name,
    column: flows.stages[node.stage],
    value: node.value ?? 0,
    x0: node.x0 ?? 0,
    x1: node.x1 ?? 0,
    y0: node.y0 ?? 0,
    y1: node.y1 ?? 0,
    mid: ((node.y0 ?? 0) + (node.y1 ?? 0)) / 2,
    last: node.stage === last,
  }));
  const byTarget = spec.mark.colorBy === 'target';
  const bands = graph.links.flatMap((link, index) => {
    const from = link.source.x1 ?? 0;
    const to = link.target.x0 ?? 0;
    const half = (link.width ?? 0) / 2;
    return Array.from({ length: STEPS + 1 }, (_, step) => {
      const t = step / STEPS;
      const centre = (link.y0 ?? 0) + ((link.y1 ?? 0) - (link.y0 ?? 0)) * ease(t);
      return {
        band: index,
        from: link.source.name,
        to: link.target.name,
        colour: byTarget ? link.target.name : link.source.name,
        value: link.value,
        x: from + (to - from) * t,
        y: centre - half,
        y2: centre + half,
      };
    });
  });
  const headings = flows.stages.map((stage, i) => {
    const at = nodes.find(node => node.column === stage && node.last === (i === last));
    return { stage, x: i === last ? (at?.x1 ?? WIDTH) : (at?.x0 ?? 0), last: i === last };
  });

  const title = flowTitle(spec.encoding.size);
  const opacity = typeof spec.mark.opacity === 'number' ? spec.mark.opacity : 0.45;
  const colour = { type: 'nominal', legend: null };
  const label = (atEnd: boolean) => ({
    data: { values: nodes.filter(node => node.last === atEnd) },
    mark: { type: 'text', align: atEnd ? 'right' : 'left', dx: atEnd ? -6 : 6, fontSize: 11, color: '#2C4258' },
    encoding: { x: { field: atEnd ? 'x0' : 'x1', ...X }, y: { field: 'mid', ...Y }, text: { field: 'name' } },
  });
  const heading = (atEnd: boolean) => ({
    data: { values: headings.filter(h => h.last === atEnd) },
    mark: { type: 'text', align: atEnd ? 'right' : 'left', baseline: 'bottom', dy: -8, fontSize: 11, fontWeight: 600, color: '#2C4258' },
    encoding: { x: { field: 'x', ...X }, y: { datum: 0, ...Y }, text: { field: 'stage' } },
  });
  return {
    layer: [
      {
        data: { values: bands },
        mark: { type: 'area', opacity, line: false },
        encoding: {
          x: { field: 'x', ...X },
          y: { field: 'y', ...Y },
          y2: { field: 'y2' },
          detail: { field: 'band' },
          color: { field: 'colour', ...colour },
          tooltip: [
            { field: 'from', type: 'nominal', title: 'From' },
            { field: 'to', type: 'nominal', title: 'To' },
            { field: 'value', type: 'quantitative', title, format: ',.4~g' },
          ],
        },
      },
      {
        data: { values: nodes },
        mark: { type: 'rect', stroke: NODE_COLOR, strokeWidth: 0.5 },
        encoding: {
          x: { field: 'x0', ...X },
          x2: { field: 'x1' },
          y: { field: 'y0', ...Y },
          y2: { field: 'y1' },
          color: { field: 'name', ...colour },
          tooltip: [
            { field: 'column', type: 'nominal', title: 'Stage' },
            { field: 'name', type: 'nominal', title: 'Value' },
            { field: 'value', type: 'quantitative', title, format: ',.4~g' },
          ],
        },
      },
      ...(spec.mark.labels === false ? [] : [label(false), label(true)]),
      heading(false),
      heading(true),
    ],
  };
}
