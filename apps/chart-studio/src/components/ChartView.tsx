import { useEffect, useRef, useState } from 'react';
import embed, { type Result } from 'vega-embed';
import type { Row } from '../data/schema';
import { toRenderSpec, type Spec } from '../spec/spec';

/** The chart is nothing more than vegaEmbed(spec). Render errors are shown, never thrown. */
export function ChartView({ spec, rows, busy }: { spec: Spec; rows: Row[]; busy?: string | null }) {
  const host = useRef<HTMLDivElement>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    let result: Result | undefined;
    embed(host.current!, toRenderSpec(spec, rows) as never, { actions: false, renderer: 'svg' })
      .then(r => {
        if (cancelled) r.finalize();
        else {
          result = r;
          setError(null);
        }
      })
      .catch((e: unknown) => {
        if (!cancelled) setError(e instanceof Error ? e.message : String(e));
      });
    return () => {
      cancelled = true;
      result?.finalize();
    };
  }, [spec, rows]);

  // Vega-Lite re-measures its container only when the window resizes, so tell it when the chart
  // area changes size for any other reason, such as the spec panel opening.
  useEffect(() => {
    const observer = new ResizeObserver(() => window.dispatchEvent(new Event('resize')));
    observer.observe(host.current!);
    return () => observer.disconnect();
  }, []);

  return (
    <div className="relative flex min-h-[320px] flex-1 flex-col rounded-[10px] border border-border bg-card px-3 pt-3.5 pb-2">
      {busy && (
        // Covers the chart while the model is working on it, so a half-finished state is never shown.
        <div
          role="status"
          data-testid="chart-busy"
          className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 rounded-[10px] bg-card/80 text-[13px] text-muted-foreground"
        >
          <span
            aria-hidden="true"
            className="size-6 animate-spin rounded-full border-2 border-border border-t-primary"
          />
          {busy}
        </div>
      )}
      {error && (
        <div role="alert" className="mb-2 rounded-md bg-red-50 px-3 py-2 font-mono text-xs text-red-700">
          Vega-Lite could not render this spec: {error}
        </div>
      )}
      {/* The chart fills whatever height the column gives it. */}
      <div ref={host} data-testid="chart" className="min-h-0 w-full flex-1" />
    </div>
  );
}
