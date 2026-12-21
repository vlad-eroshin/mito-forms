import { useEffect, useMemo, useRef, useState } from 'react';
import embed, { type Result } from 'vega-embed';
import type { ColumnSchema, Row } from '../data/schema';
import { livePlan } from '../spec/liveData';
import { chartSizing, toRenderSpec, type Box, type Spec } from '../spec/spec';
import { syncStickyAxes } from './stickyAxis';

/** The chart is nothing more than vegaEmbed(spec). Render errors are shown, never thrown. */
export function ChartView({
  spec,
  rows,
  schema,
  busy,
  fit = false,
  onScrollsChange,
}: {
  spec: Spec;
  rows: Row[];
  schema: ColumnSchema[];
  busy?: string | null;
  /** Squeeze the chart into the frame even when it has more categories than fit. */
  fit?: boolean;
  /** Told whether the chart, left to itself, is larger than its frame. */
  onScrollsChange?: (scrolls: boolean) => void;
}) {
  const frame = useRef<HTMLDivElement>(null);
  const host = useRef<HTMLDivElement>(null);
  const pinTop = useRef<HTMLDivElement>(null);
  const pinBottom = useRef<HTMLDivElement>(null);
  const pinLeft = useRef<HTMLDivElement>(null);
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

  const sizing = useMemo(() => (box ? chartSizing(spec, schema, box, fit) : null), [spec, schema, box, fit]);
  // Whether the chart would outgrow the frame if it were not being fitted.
  const natural = useMemo(() => (box ? chartSizing(spec, schema, box) : null), [spec, schema, box]);
  const wouldScroll = natural !== null && !(natural.fillsWidth && natural.fillsHeight);
  useEffect(() => onScrollsChange?.(wouldScroll), [onScrollsChange, wouldScroll]);
  // A chart that fills its box resizes itself; only a change in the sizing decision redraws it.
  const sizingKey = sizing && JSON.stringify(sizing);

  // The chart on screen. It stays there, alive, until the next one has finished drawing.
  const shown = useRef<{ result: Result; stage: HTMLDivElement; shape: string; pin: () => void } | null>(null);
  const clearShown = () => {
    shown.current?.result.finalize();
    shown.current?.stage.remove();
    shown.current = null;
  };
  useEffect(() => clearShown, []);

  useEffect(() => {
    if (!sizing) return;
    let cancelled = false;
    const plan = livePlan(toRenderSpec(spec, rows, sizing));
    const live = shown.current;
    if (live && live.shape === plan.shape) {
      // Only the rows changed, as when a filter is dragged: hand them to the chart that is already
      // drawn. Its scales, axes and legend follow, and nothing is compiled, fetched or laid out
      // again, so the chart keeps up with the drag.
      const { view } = live.result;
      for (const [name, values] of Object.entries(plan.datasets)) view.data(name, values);
      view
        .resize()
        .runAsync()
        .then(() => {
          if (cancelled || shown.current !== live) return;
          setError(null);
          live.pin();
        })
        .catch((e: unknown) => {
          if (!cancelled) setError(e instanceof Error ? e.message : String(e));
        });
      return () => {
        cancelled = true;
      };
    }
    // Each drawing gets an element of its own, laid over the chart on screen and hidden until it is
    // ready. Drawing straight into the host emptied it first, so every change of rows blanked the
    // chart, and a map, which fetches its outlines, stayed blank for as long as that took. It also
    // means a drawing that finishes late can never take the place of a newer one.
    const stage = document.createElement('div');
    stage.style.cssText = 'position:absolute;inset:0;visibility:hidden';
    host.current!.append(stage);
    embed(stage, plan.spec as never, { actions: false, renderer: 'svg' })
      .then(r => {
        if (cancelled) {
          r.finalize();
          stage.remove();
          return;
        }
        clearShown();
        stage.style.cssText = '';
        stage.classList.toggle('w-full', sizing.fillsWidth);
        stage.classList.toggle('h-full', sizing.fillsHeight);
        const pin = () =>
          syncStickyAxes(
            host.current!,
            { top: pinTop.current, bottom: pinBottom.current, left: pinLeft.current },
            // Panels each carry their own axes; there is no single axis to pin.
            spec.encoding.facet?.field
              ? { vertical: false, horizontal: false }
              : { vertical: !sizing.fillsHeight, horizontal: !sizing.fillsWidth }
          );
        shown.current = { result: r, stage, shape: plan.shape, pin };
        setError(null);
        pin();
        // A chart that fills the frame's width redraws itself when the frame changes; follow it.
        r.view.addResizeListener(pin);
      })
      .catch((e: unknown) => {
        stage.remove();
        if (cancelled) return;
        // A chart that no longer matches the spec is worse than none beside the error.
        clearShown();
        setError(e instanceof Error ? e.message : String(e));
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [spec, rows, sizingKey]);

  const scrolls = sizing !== null && !(sizing.fillsWidth && sizing.fillsHeight);

  return (
    <div className="relative flex min-h-[320px] flex-1 flex-col rounded-xl border border-border bg-card px-3 pt-3.5 pb-2 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_4px_16px_-8px_rgba(15,23,42,0.08)]">
      {busy && (
        // Covers the chart while the model is working on it, so a half-finished state is never shown.
        <div
          role="status"
          data-testid="chart-busy"
          className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 rounded-xl bg-card/80 text-[13px] text-muted-foreground"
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
          {/* Zero-size anchors that stay at the edges of the scroll area and carry the pinned axes. */}
          <div ref={pinTop} data-testid="pin-top" className="sticky top-0 left-0 z-[2] h-0" />
          <div ref={pinLeft} data-testid="pin-left" className="sticky top-0 left-0 z-[1] h-0 w-0" />
          <div
            ref={host}
            data-testid="chart"
            className={[
              'relative',
              sizing?.fillsWidth === false ? 'w-max' : 'w-full',
              sizing?.fillsHeight === false ? '' : 'h-full',
            ].join(' ')}
          />
          <div ref={pinBottom} data-testid="pin-bottom" className="sticky bottom-0 left-0 z-[2] h-0" />
        </div>
      </div>
    </div>
  );
}
