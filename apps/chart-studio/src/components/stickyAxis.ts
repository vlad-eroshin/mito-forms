const SVG_NS = 'http://www.w3.org/2000/svg';

type Edge = 'top' | 'bottom' | 'left';

/**
 * Keep an axis in view while a chart larger than its frame scrolls.
 *
 * Vega draws the axis inside the same picture as the marks, so it scrolls away with them. This
 * copies the drawn axis into a small picture of its own, which CSS pins to an edge of the scroll
 * area. The copy sits exactly over the original until the chart is scrolled, then stays put.
 *
 * `holders` are zero-size sticky elements placed around the chart; each receives the copy for its
 * edge, or is emptied when that edge has no axis to pin.
 */
export function syncStickyAxes(
  chart: HTMLElement,
  holders: Record<Edge, HTMLElement | null>,
  scrolls: { vertical: boolean; horizontal: boolean }
): void {
  for (const holder of Object.values(holders)) holder?.replaceChildren();
  const svg = chart.querySelector('svg');
  if (!svg) return;
  const width = svg.clientWidth;
  const height = svg.clientHeight;

  const pin = (axisName: 'X' | 'Y') => {
    // The labelled axis group; grid lines are a separate, unlabelled group and stay behind.
    const axis = svg.querySelector<SVGGElement>(`g.role-axis[aria-label^="${axisName}-axis"]`);
    const matrix = axis?.getCTM();
    if (!axis || !matrix) return;

    const copy = axis.cloneNode(true) as SVGGElement;
    copy.querySelectorAll('.role-axis-grid').forEach(grid => grid.remove());
    copy.setAttribute('transform', `matrix(${matrix.a},${matrix.b},${matrix.c},${matrix.d},${matrix.e},${matrix.f})`);
    const shift = document.createElementNS(SVG_NS, 'g');
    shift.append(copy);
    const overlay = document.createElementNS(SVG_NS, 'svg');
    overlay.append(shift);
    overlay.setAttribute('aria-hidden', 'true');
    overlay.style.cssText = 'position:absolute;display:block;background:var(--card);pointer-events:none;';

    // Measure the copy where it will live; it has to be in the document for that.
    const probe = holders.top ?? holders.left ?? holders.bottom;
    if (!probe) return;
    probe.append(overlay);
    const box = copy.getBBox();
    const left = matrix.e + box.x;
    const top = matrix.f + box.y;
    const right = left + box.width;
    const bottom = top + box.height;
    overlay.remove();

    const place = (edge: Edge, w: number, h: number, dx: number, dy: number, css: string) => {
      const holder = holders[edge];
      if (!holder) return;
      overlay.setAttribute('width', String(w));
      overlay.setAttribute('height', String(h));
      shift.setAttribute('transform', `translate(${dx},${dy})`);
      overlay.style.cssText += css;
      holder.append(overlay);
    };

    if (axisName === 'X' && scrolls.vertical) {
      // An axis in the top half is pinned to the top, otherwise to the bottom.
      if (top < height / 2) place('top', width, Math.ceil(bottom), 0, 0, 'top:0;left:0;');
      else {
        const strip = Math.ceil(height - top) + 3;
        place('bottom', width, strip, 0, -(height - strip), 'bottom:0;left:0;');
      }
    }
    if (axisName === 'Y' && scrolls.horizontal && left < width / 2) {
      place('left', Math.ceil(right) + 3, height, 0, 0, 'top:0;left:0;');
    }
  };

  pin('X');
  pin('Y');
}
