import usUrl from 'vega-datasets/data/us-10m.json?url';
import worldUrl from 'vega-datasets/data/world-110m.json?url';
import type { Row } from '../data/schema';
import type { GeoKind } from '../data/geo';
import { MAP_MARK, mapData, measureTitle } from './map';
import type { Spec } from './spec';

const OUTLINES: Record<GeoKind, { url: string; feature: string; projection: string }> = {
  'us-state': { url: usUrl, feature: 'states', projection: 'albersUsa' },
  country: { url: worldUrl, feature: 'countries', projection: 'equalEarth' },
};

/** Fill of a region the data says nothing about. */
const NO_DATA = '#F1F1F3';

/**
 * The Vega-Lite a map is drawn from. The stored spec only says which column names the places and
 * which number shades them; here the outlines become the data, and each one looks up its number
 * among the rows summarised per place. This is the one chart the app draws in layers, and the
 * layers are the app's: the stored spec, and anything the model writes, stays a single view.
 */
export function mapRenderSpec(spec: Spec, rows: Row[]): Record<string, unknown> {
  const { regions, kind } = mapData(spec, rows);
  const outline = OUTLINES[kind];
  const color = spec.encoding.color ?? {};
  const title = measureTitle(color);
  const placeTitle = spec.encoding.detail?.title ?? spec.encoding.detail?.field ?? 'Place';
  const projection = (spec.projection as { type?: string } | undefined)?.type ?? outline.projection;
  const { tooltip, type: _type, clip: _clip, ...mark } = spec.mark;
  const outlines = { url: outline.url, format: { type: 'topojson', feature: outline.feature } };
  const border = { stroke: '#FFFFFF', strokeWidth: 0.5, ...mark, type: MAP_MARK };
  return {
    projection: { type: projection },
    // Two layers over the same outlines. The first draws every region in a neutral fill, so the
    // map keeps its shape; the second draws the regions the rows name, shaded by their number.
    // Vega-Lite leaves out of the second any region whose lookup found nothing.
    layer: [
      { data: outlines, mark: { ...border, fill: NO_DATA, tooltip: null } },
      {
        data: outlines,
        transform: [{ lookup: 'id', from: { data: { values: regions }, key: 'id', fields: ['region', 'value'] } }],
        mark: border,
        encoding: {
          color: {
            field: 'value',
            type: 'quantitative',
            title,
            ...(color.scale ? { scale: color.scale } : {}),
            ...(color.legend !== undefined ? { legend: color.legend } : {}),
          },
          ...(tooltip === false
            ? {}
            : {
                tooltip: [
                  { field: 'region', type: 'nominal', title: placeTitle },
                  { field: 'value', type: 'quantitative', title, format: ',.4~g' },
                ],
              }),
        },
      },
    ],
  };
}
