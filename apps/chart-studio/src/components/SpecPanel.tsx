import { useState } from 'react';
import type { Spec } from '../spec/spec';

export function SpecPanel({ spec }: { spec: Spec }) {
  const [copied, setCopied] = useState(false);
  const json = JSON.stringify(spec, null, 2);

  const copy = async () => {
    await navigator.clipboard.writeText(json);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <div className="flex h-[260px] flex-none flex-col rounded-[10px] border border-border bg-card px-3.5 py-3">
      <div className="mb-2 flex items-center justify-between">
        <div className="text-[11px] font-semibold uppercase tracking-[0.06em] text-muted-foreground">
          Vega-Lite spec
        </div>
        <button
          type="button"
          onClick={copy}
          className="cursor-pointer rounded-md border border-border px-2 py-0.5 text-[11px] text-muted-foreground hover:bg-muted"
        >
          {copied ? 'Copied' : 'Copy'}
        </button>
      </div>
      <pre data-testid="spec" className="m-0 min-h-0 flex-1 overflow-auto font-mono text-[11px] leading-[1.6] text-[var(--strong)]">
        {json}
      </pre>
    </div>
  );
}
