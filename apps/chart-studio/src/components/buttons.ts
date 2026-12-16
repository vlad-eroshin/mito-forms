/**
 * The app's small buttons, coloured by what pressing one does, so the kinds can be told apart at a
 * glance: plain for showing or hiding something, violet for handing work to the agent, rose for
 * taking work back. The one filled button, Send, keeps the accent blue.
 */
const BASE =
  'cursor-pointer whitespace-nowrap rounded-md border px-2 py-0.5 text-[11px] font-medium transition-colors disabled:cursor-default disabled:opacity-40';

export const BUTTON = {
  /** Shows, hides or adds something on screen. */
  plain: `${BASE} border-border bg-card text-strong hover:bg-muted`,
  /** Sends a request to the agent. */
  agent: `${BASE} border-violet-200 bg-violet-50 text-violet-700 hover:border-violet-300 hover:bg-violet-100`,
  /** Throws work away: resets the chart or starts the dataset over. */
  reset: `${BASE} border-rose-200 bg-rose-50 text-rose-700 hover:border-rose-300 hover:bg-rose-100`,
} as const;
