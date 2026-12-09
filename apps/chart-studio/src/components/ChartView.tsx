import { useEffect, useMemo, useRef, useState } from 'react';
import embed, { type Result } from 'vega-embed';
import type { ColumnSchema, Row } from '../data/schema';
import { chartSizing, toRenderSpec, type Box, type Spec } from '../spec/spec';

/** The chart is nothing more than vegaEmbed(spec). Render errors are shown, never thrown. */
export function ChartView({
  spec,
  rows,
  schema,
  busy,
}: {
  spec: Spec;
  rows: Row[];
  schema: ColumnSchema[];
  busy?: string | null;
}) {
  const frame = useRef<HTMLDivElement>(null);
  const host = useRef<HTMLDivElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [box, setBox] = useState<Box | null>(null);

  // Measure the frame, which the page layout sizes, never the chart, which may be far larger.
  useEffect(() => {
    const element = frame.current!;
    const observer = new ResizeObserver(() => {
      setBox({ width: element.clientWidth, height: element.clientHeight });
      // Vega-Lite re-measures a container-sized chart only when the window resizes, so tell it
      // when the chart area changes for any other reason, such as the spec panel opening.
      window.dispatchEvent(new Event('resize'));
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const sizing = useMemo(() => (box ? chartSizing(spec, schema, box) : null), [spec, schema, box]);
  // A chart that fills its box resizes itself; only a change in the sizing decision redraws it.
  const sizingKey = sizing && JSON.stringify(sizing);

  useEffect(() => {
    if (!sizing) return;
    let cancelled = false;
    let result: Result | undefined;
    embed(host.current!, toRenderSpec(spec, rows, sizing) as never, { actions: false, renderer: 'svg' })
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [spec, rows, sizingKey]);

  const scrolls = sizing !== null && !(sizing.fillsWidth && sizing.fillsHeight);

  return (
    <div className="relative flex min-h-[320px] flex-1 flex-col rounded-[10px] border border-border bg-card px-3 pt-3.5 pb-2">
      {busy && (
        // Covers the chart while the model is working on it, so a half-finished state is never shown.
        <div
          role="status"
          data-testid="chart-busy"
          className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 rounded-[10px] bg-card/80 text-[13px] text-muted-foreground"
        >
          <span aria-hidden="true" className="size-6 animate-spin rounded-full border-2 border-border border-t-primary" />
          {busy}
        </div>
      )}
      {error && (
        <div role="alert" className="mb-2 rounded-md bg-red-50 px-3 py-2 font-mono text-xs text-red-700">
          Vega-Lite could not render this spec: {error}
        </div>
      )}
      {/* The frame takes whatever the column gives it; a chart larger than the frame scrolls inside it. */}
      <div ref={frame} className="relative min-h-0 flex-1">
        <div
          data-testid="chart-scroll"
          data-scrolls={scrolls || undefined}
          tabIndex={scrolls ? 0 : undefined}
          className={`absolute inset-0 ${scrolls ? 'overflow-auto' : 'overflow-hidden'}`}
        >
          <div
            ref={host}
            data-testid="chart"
            className={[
              sizing?.fillsWidth === false ? 'w-max' : 'w-full',
              sizing?.fillsHeight === false ? '' : 'h-full',
            ].join(' ')}
          />
        </div>
      </div>
    </div>
  );
}
