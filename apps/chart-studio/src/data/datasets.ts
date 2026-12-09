import carsUrl from 'vega-datasets/data/cars.json?url';
import penguinsUrl from 'vega-datasets/data/penguins.json?url';
import weatherUrl from 'vega-datasets/data/seattle-weather.csv?url';
import moviesUrl from 'vega-datasets/data/movies.json?url';
import type { Spec } from '../spec/spec';
import { deriveSchema, type ColumnSchema, type Row } from './schema';

export type DatasetId = 'cars' | 'penguins' | 'seattle-weather' | 'movies';

export type DatasetInfo = {
  id: DatasetId;
  file: string;
  url: string;
  /** Shown until the agent produces a chart. */
  defaultSpec: Spec;
};

export type LoadedDataset = { info: DatasetInfo; rows: Row[]; schema: ColumnSchema[] };

export const DATASETS: DatasetInfo[] = [
  {
    id: 'cars',
    file: 'cars.json',
    url: carsUrl,
    defaultSpec: {
      title: 'Horsepower vs Fuel Efficiency',
      mark: { type: 'point' },
      encoding: {
        x: { field: 'Horsepower', type: 'quantitative' },
        y: { field: 'Miles_per_Gallon', type: 'quantitative' },
        color: { field: 'Origin', type: 'nominal' },
      },
    },
  },
  {
    id: 'penguins',
    file: 'penguins.json',
    url: penguinsUrl,
    defaultSpec: {
      title: 'Flipper Length vs Body Mass',
      mark: { type: 'point' },
      encoding: {
        x: { field: 'Flipper Length (mm)', type: 'quantitative', scale: { zero: false } },
        y: { field: 'Body Mass (g)', type: 'quantitative', scale: { zero: false } },
        color: { field: 'Species', type: 'nominal' },
      },
    },
  },
  {
    id: 'seattle-weather',
    file: 'seattle-weather.csv',
    url: weatherUrl,
    defaultSpec: {
      title: 'Seattle Monthly Maximum Temperature',
      mark: { type: 'line' },
      encoding: {
        x: { field: 'date', type: 'temporal', timeUnit: 'yearmonth' },
        y: { field: 'temp_max', type: 'quantitative', aggregate: 'mean' },
      },
    },
  },
  {
    id: 'movies',
    file: 'movies.json',
    url: moviesUrl,
    defaultSpec: {
      title: 'Average IMDB Rating by Genre',
      mark: { type: 'bar' },
      encoding: {
        x: { field: 'Major Genre', type: 'nominal' },
        y: { field: 'IMDB Rating', type: 'quantitative', aggregate: 'mean' },
      },
    },
  },
];

export const getDatasetInfo = (id: DatasetId) => DATASETS.find(d => d.id === id)!;

const cache = new Map<DatasetId, Promise<LoadedDataset>>();

export function loadDataset(id: DatasetId): Promise<LoadedDataset> {
  let pending = cache.get(id);
  if (!pending) {
    pending = fetchDataset(getDatasetInfo(id));
    cache.set(id, pending);
    pending.catch(() => cache.delete(id));
  }
  return pending;
}

async function fetchDataset(info: DatasetInfo): Promise<LoadedDataset> {
  const response = await fetch(info.url);
  if (!response.ok) {
    throw new Error(`Could not load ${info.file} (${response.status})`);
  }
  const rows: Row[] = info.file.endsWith('.csv')
    ? parseCsv(await response.text())
    : await response.json();
  return { info, rows, schema: deriveSchema(rows) };
}

const NUMERIC = /^-?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/i;

/**
 * Minimal CSV reader for the bundled datasets: comma separated, optional double-quoted cells.
 * Cells that look numeric become numbers; empty cells become null.
 */
export function parseCsv(text: string): Row[] {
  const lines = text.split(/\r?\n/).filter(line => line.length > 0);
  if (lines.length === 0) return [];
  const header = splitCsvLine(lines[0]);
  return lines.slice(1).map(line => {
    const cells = splitCsvLine(line);
    const row: Row = {};
    header.forEach((name, i) => {
      const cell = cells[i] ?? '';
      row[name] = cell === '' ? null : NUMERIC.test(cell) ? Number(cell) : cell;
    });
    return row;
  });
}

function splitCsvLine(line: string): string[] {
  const cells: string[] = [];
  let current = '';
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (quoted) {
      if (ch === '"' && line[i + 1] === '"') {
        current += '"';
        i++;
      } else if (ch === '"') {
        quoted = false;
      } else {
        current += ch;
      }
    } else if (ch === '"') {
      quoted = true;
    } else if (ch === ',') {
      cells.push(current);
      current = '';
    } else {
      current += ch;
    }
  }
  cells.push(current);
  return cells;
}
