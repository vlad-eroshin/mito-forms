import React from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import type { FieldsetProps } from '@mito-forms/core';
import { cn } from '../lib/utils';

type LegendProps = Pick<FieldsetProps, 'legend' | 'collapsible' | 'collapsed' | 'onCollapse'>;

export const FieldsetLegend: React.FunctionComponent<LegendProps> = ({
  legend,
  collapsible,
  collapsed,
  onCollapse,
}) => {
  if (!legend && !collapsible) {
    return null;
  }
  if (!collapsible) {
    return <legend className="mf-legend">{legend}</legend>;
  }
  return (
    <legend className="mf-legend">
      <button
        type="button"
        onClick={onCollapse}
        aria-expanded={!collapsed}
        className="inline-flex items-center gap-1 rounded-sm outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
      >
        {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
        {legend}
      </button>
    </legend>
  );
};

export const FieldsetDecorator: React.FunctionComponent<FieldsetProps> = ({
  legend,
  children,
  collapsible,
  collapsed,
  onCollapse,
}) => {
  return (
    <fieldset className="mf-fieldset min-w-0 [&:not(:last-child)]:mb-4">
      <FieldsetLegend
        legend={legend}
        collapsible={collapsible}
        collapsed={collapsed}
        onCollapse={onCollapse}
      />
      {!collapsed && <div className="space-y-4">{children}</div>}
    </fieldset>
  );
};

FieldsetDecorator.displayName = 'FieldsetDecorator';

const GRID_COLS: { [key: number]: string } = {
  1: 'grid-cols-1',
  2: 'grid-cols-2',
  3: 'grid-cols-3',
  4: 'grid-cols-4',
  5: 'grid-cols-5',
  6: 'grid-cols-6',
};

export const MultiColumnFieldsetDecorator: React.FunctionComponent<FieldsetProps> = ({
  legend,
  children,
  collapsible,
  collapsed,
  onCollapse,
  config,
}) => {
  const nCols = Number(config?.customProps?.columns) || 2;
  return (
    <fieldset className="mf-fieldset min-w-0 [&:not(:last-child)]:mb-4">
      <FieldsetLegend
        legend={legend}
        collapsible={collapsible}
        collapsed={collapsed}
        onCollapse={onCollapse}
      />
      {!collapsed && (
        <div className={cn('grid gap-4', GRID_COLS[nCols] || GRID_COLS[2])}>{children}</div>
      )}
    </fieldset>
  );
};

MultiColumnFieldsetDecorator.displayName = 'MultiColumnFieldsetDecorator';
