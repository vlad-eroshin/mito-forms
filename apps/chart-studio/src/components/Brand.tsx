import type { ReactNode } from 'react';

/** The Chart Studio mark: bars for the chart, a spark for the agent that arranges it. */
export function Logo({ size = 24 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true" className="flex-none">
      <rect width="32" height="32" rx="8" fill="var(--primary)" />
      <rect x="7" y="18" width="4.5" height="7" rx="1.2" fill="#fff" opacity=".7" />
      <rect x="13.75" y="13" width="4.5" height="12" rx="1.2" fill="#fff" opacity=".85" />
      <rect x="20.5" y="16" width="4.5" height="9" rx="1.2" fill="#fff" />
      <path d="M22.75 5l1.25 3 3 1.25-3 1.25-1.25 3-1.25-3-3-1.25 3-1.25z" fill="#fbbf24" />
    </svg>
  );
}

const ICONS = {
  controls: <path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0M16 4v4M10 10v4M18 16v4" />,
  agent: <path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9zM19 16l.8 2.2L22 19l-2.2.8L19 22l-.8-2.200L16 19l2.200-.8z" />,
};

/**
 * The bar at the top of a side panel. It stays put while the panel's content scrolls, and is
 * set off from the content by a hairline, with small capitals so it reads as the panel's name.
 */
export function PanelHeader({ icon, title, children }: { icon: keyof typeof ICONS; title: string; children?: ReactNode }) {
  return (
    <div className="flex h-11 flex-none items-center gap-2 border-b border-panel-border bg-panel px-4">
      <svg
        width="15"
        height="15"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
        className="flex-none text-strong"
      >
        {ICONS[icon]}
      </svg>
      <h2 className="m-0 text-[12px] font-semibold uppercase tracking-[0.06em] text-foreground">{title}</h2>
      {children && <div className="ml-auto flex items-center gap-2">{children}</div>}
    </div>
  );
}
