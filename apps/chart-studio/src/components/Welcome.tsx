import { DATASETS, type DatasetId } from '../data/datasets';
import { Logo } from './Brand';

/** One line on what each dataset holds, for someone choosing where to start. */
const ABOUT: Record<DatasetId, string> = {
  cars: 'Cars from 1970 to 1982: mileage, horsepower, weight and where they were built.',
  penguins: 'Body measurements of penguins from three species on three Antarctic islands.',
  'seattle-weather': 'Daily weather in Seattle over four years: temperature, rain, wind.',
  movies: 'Films with their ratings, budgets, box office takings and genres.',
  gapminder: 'Life expectancy, fertility and population of countries over five decades.',
  stocks: 'Monthly share prices of five technology companies.',
  birdstrikes: 'Aircraft collisions with birds: where, when, in which phase of flight, at what cost.',
  disasters: 'Deaths from natural disasters around the world, by kind and year.',
  unemployment: 'Unemployment in the United States by industry, month by month.',
  income: 'Share of households in each income bracket, for every US state.',
  'health-income': 'Income, health and population of the world’s countries.',
  airports: 'Airports of the United States, with their state and position.',
  'la-riots': 'People who died in the 1992 Los Angeles riots: who they were and how.',
  barley: 'Barley yields by variety and farm site over two years.',
};

/**
 * The first screen: nothing but the choice of dataset. No dataset is loaded and no agent turn is
 * started until one is chosen, so opening the page costs nothing.
 */
export function Welcome({ last, onPick }: { last: DatasetId | null; onPick: (id: DatasetId) => void }) {
  return (
    <div className="fixed inset-0 flex flex-col overflow-y-auto bg-background">
      <header className="flex h-[52px] flex-none items-center gap-3.5 border-b border-bar-border bg-bar px-5 text-bar-foreground">
        <Logo size={26} />
        <div className="text-[15px] font-semibold tracking-[-0.015em]">Chart Studio</div>
      </header>
      <main className="mx-auto flex w-full max-w-[960px] flex-col gap-6 px-6 py-12">
        <div className="flex flex-col gap-2">
          <h1 className="m-0 text-[26px] font-semibold tracking-[-0.02em] text-foreground">Choose a dataset to start</h1>
          <p className="m-0 max-w-[620px] text-[14.5px] leading-normal text-muted-foreground">
            The agent picks a first chart for it and sets up the editor and filters around that chart. You can
            switch to another dataset at any time from the top bar.
          </p>
        </div>
        <ul className="m-0 grid list-none grid-cols-[repeat(auto-fill,minmax(270px,1fr))] gap-3 p-0" data-testid="dataset-choices">
          {DATASETS.map(dataset => (
            <li key={dataset.id} className="flex">
              <button
                type="button"
                data-dataset={dataset.id}
                onClick={() => onPick(dataset.id)}
                className="group flex w-full cursor-pointer flex-col gap-1.5 rounded-xl border border-border bg-card px-4 py-3.5 text-left shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition-[border-color,box-shadow] hover:border-violet-400 hover:shadow-[0_4px_16px_-6px_rgb(124_58_237/0.35)] focus-visible:border-violet-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-300"
              >
                <span className="flex items-center gap-2">
                  <span className="font-mono text-[13.5px] font-medium text-foreground">{dataset.file}</span>
                  {dataset.id === last && (
                    <span className="rounded-full bg-violet-100 px-2 py-px text-[10.5px] font-medium text-violet-800">
                      Last opened
                    </span>
                  )}
                  <span aria-hidden="true" className="ml-auto text-violet-500 opacity-0 transition-opacity group-hover:opacity-100">
                    →
                  </span>
                </span>
                <span className="text-[12.5px] leading-normal text-muted-foreground">{ABOUT[dataset.id]}</span>
              </button>
            </li>
          ))}
        </ul>
      </main>
    </div>
  );
}
