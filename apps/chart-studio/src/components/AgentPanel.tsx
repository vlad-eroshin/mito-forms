import type { ColumnSchema } from '../data/schema';
import type { Spec } from '../spec/spec';

const TYPE_LABEL = { quantitative: 'number', nominal: 'category', ordinal: 'ordered', temporal: 'date' };

function describe(column: ColumnSchema) {
  if (column.min !== undefined && column.max !== undefined) return `${column.min} – ${column.max}`;
  return `${column.cardinality} values`;
}

/**
 * Right-hand column. The agent itself arrives in step 3; until then this shows exactly what a turn
 * will carry: the column schema (never the rows) and the paths the user has edited by hand.
 */
export function AgentPanel({
  schema,
  spec,
  editedPaths,
}: {
  schema: ColumnSchema[];
  spec: Spec;
  editedPaths: string[];
}) {
  const state = { mark: spec.mark.type, edited: editedPaths };
  return (
    <aside className="flex w-[320px] flex-none flex-col gap-3.5 overflow-y-auto border-l border-border bg-card px-4 py-[18px]">
      <div className="text-[13px] font-semibold">Agent</div>

      <div className="rounded-[9px] border border-border bg-background px-3 py-[11px]">
        <div className="mb-1.5 text-[10px] font-semibold uppercase tracking-[0.06em] text-muted-foreground">
          State sent with the turn
        </div>
        <pre data-testid="turn-state" className="m-0 whitespace-pre-wrap font-mono text-[10.5px] leading-[1.6] text-[#44403C]">
          {JSON.stringify(state, null, 2)}
        </pre>
      </div>
      <div className="text-[11px] leading-normal text-faint">
        The <code className="font-mono text-[10.5px] text-muted-foreground">edited</code> list is what will stop the
        model overwriting a choice you made by hand.
      </div>

      <div>
        <div className="mb-1.5 text-[10px] font-semibold uppercase tracking-[0.06em] text-muted-foreground">
          What the model sees · {schema.length} columns
        </div>
        <ul className="m-0 flex list-none flex-col gap-1 p-0">
          {schema.map(column => (
            <li key={column.name} className="flex items-baseline gap-2 text-xs">
              <span className="min-w-0 flex-1 truncate font-mono text-[11px]" title={column.name}>
                {column.name}
              </span>
              <span className="flex-none text-[11px] text-muted-foreground">{TYPE_LABEL[column.type]}</span>
              <span className="w-[92px] flex-none truncate text-right font-mono text-[10.5px] text-faint">
                {describe(column)}
              </span>
            </li>
          ))}
        </ul>
      </div>

      <div className="mt-auto rounded-[9px] border border-border bg-background px-3.5 py-2.5 text-[13px] text-faint">
        The agent is not connected yet.
      </div>
    </aside>
  );
}
