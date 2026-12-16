import carsUrl from 'vega-datasets/data/cars.json?url';
import penguinsUrl from 'vega-datasets/data/penguins.json?url';
import weatherUrl from 'vega-datasets/data/seattle-weather.csv?url';
import moviesUrl from 'vega-datasets/data/movies.json?url';
import gapminderUrl from 'vega-datasets/data/gapminder.json?url';
import stocksUrl from 'vega-datasets/data/stocks.csv?url';
import birdstrikesUrl from 'vega-datasets/data/birdstrikes.csv?url';
import disastersUrl from 'vega-datasets/data/disasters.csv?url';
import unemploymentUrl from 'vega-datasets/data/unemployment-across-industries.json?url';
import incomeUrl from 'vega-datasets/data/income.json?url';
import healthIncomeUrl from 'vega-datasets/data/gapminder-health-income.csv?url';
import airportsUrl from 'vega-datasets/data/airports.csv?url';
import riotsUrl from 'vega-datasets/data/la-riots.csv?url';
import barleyUrl from 'vega-datasets/data/barley.json?url';
import type { Spec } from '../spec/spec';
import { deriveSchema, type ColumnSchema, type Row } from './schema';

export type DatasetId =
  | 'cars'
  | 'penguins'
  | 'seattle-weather'
  | 'movies'
  | 'gapminder'
  | 'stocks'
  | 'birdstrikes'
  | 'disasters'
  | 'unemployment'
  | 'income'
  | 'health-income'
  | 'airports'
  | 'la-riots'
  | 'barley';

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
  {
    // Countries every five years from 1955 to 2005: population, life expectancy, fertility.
    id: 'gapminder',
    file: 'gapminder.json',
    url: gapminderUrl,
    defaultSpec: {
      title: 'Fertility vs Life Expectancy',
      mark: { type: 'point' },
      encoding: {
        x: { field: 'fertility', type: 'quantitative' },
        y: { field: 'life_expect', type: 'quantitative', scale: { zero: false } },
      },
    },
  },
  {
    // Monthly share prices of five technology companies, 2000 to 2010.
    id: 'stocks',
    file: 'stocks.csv',
    url: stocksUrl,
    defaultSpec: {
      title: 'Share Price by Company',
      mark: { type: 'line' },
      encoding: {
        x: { field: 'date', type: 'temporal' },
        y: { field: 'price', type: 'quantitative' },
        color: { field: 'symbol', type: 'nominal' },
      },
    },
  },
  {
    // Ten thousand aircraft bird strikes: species, phase of flight, time of day, repair cost.
    id: 'birdstrikes',
    file: 'birdstrikes.csv',
    url: birdstrikesUrl,
    defaultSpec: {
      title: 'Bird Strikes by Phase of Flight',
      mark: { type: 'bar' },
      encoding: {
        x: { field: 'Phase of flight', type: 'nominal' },
        y: { type: 'quantitative', aggregate: 'count' },
      },
    },
  },
  {
    // Deaths from natural disasters worldwide by kind and year, 1900 to 2017.
    id: 'disasters',
    file: 'disasters.csv',
    url: disastersUrl,
    defaultSpec: {
      title: 'Deaths from Natural Disasters by Year',
      mark: { type: 'bar' },
      encoding: {
        x: { field: 'Year', type: 'ordinal' },
        y: { field: 'Deaths', type: 'quantitative', aggregate: 'sum' },
        color: { field: 'Entity', type: 'nominal' },
      },
    },
  },
  {
    // US unemployment by industry, monthly, 2000 to 2010.
    id: 'unemployment',
    file: 'unemployment-across-industries.json',
    url: unemploymentUrl,
    defaultSpec: {
      title: 'Unemployed by Industry',
      mark: { type: 'area' },
      encoding: {
        x: { field: 'date', type: 'temporal', timeUnit: 'yearmonth' },
        y: { field: 'count', type: 'quantitative', aggregate: 'sum' },
        color: { field: 'series', type: 'nominal' },
      },
    },
  },
  {
    // Share of households in each income bracket, by US state. States for a map; region and bracket for a Sankey.
    id: 'income',
    file: 'income.json',
    url: incomeUrl,
    defaultSpec: {
      title: 'Share of Households by Income Bracket',
      mark: { type: 'bar' },
      encoding: {
        x: { field: 'group', type: 'nominal', sort: null },
        y: { field: 'pct', type: 'quantitative', aggregate: 'mean' },
        color: { field: 'region', type: 'nominal' },
      },
    },
  },
  {
    // One row per country: income, life expectancy, population, world region. Countries for a world map.
    id: 'health-income',
    file: 'gapminder-health-income.csv',
    url: healthIncomeUrl,
    defaultSpec: {
      title: 'Income vs Life Expectancy',
      mark: { type: 'point' },
      encoding: {
        x: { field: 'income', type: 'quantitative', scale: { type: 'log' } },
        y: { field: 'health', type: 'quantitative', scale: { zero: false } },
        color: { field: 'region', type: 'nominal' },
        size: { field: 'population', type: 'quantitative' },
      },
    },
  },
  {
    // US airports with their state. A map by counting rows per state.
    id: 'airports',
    file: 'airports.csv',
    url: airportsUrl,
    defaultSpec: {
      title: 'Airports by State',
      mark: { type: 'bar' },
      encoding: {
        y: { field: 'state', type: 'nominal', sort: '-x' },
        x: { aggregate: 'count', type: 'quantitative' },
      },
    },
  },
  {
    // Deaths during the 1992 Los Angeles riots: gender, race and cause, all categories. Built for a Sankey.
    id: 'la-riots',
    file: 'la-riots.csv',
    url: riotsUrl,
    defaultSpec: {
      title: 'Deaths by Cause',
      mark: { type: 'bar' },
      encoding: {
        y: { field: 'type', type: 'nominal', sort: '-x' },
        x: { aggregate: 'count', type: 'quantitative' },
        color: { field: 'race', type: 'nominal' },
      },
    },
  },
  {
    // Barley yields by variety, site and year: a number to sum along a flow of categories.
    id: 'barley',
    file: 'barley.json',
    url: barleyUrl,
    defaultSpec: {
      title: 'Barley Yield by Variety',
      mark: { type: 'bar' },
      encoding: {
        y: { field: 'variety', type: 'nominal', sort: '-x' },
        x: { field: 'yield', type: 'quantitative', aggregate: 'sum' },
        color: { field: 'site', type: 'nominal' },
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
