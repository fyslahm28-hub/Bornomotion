// src/utils/canvasGrid.ts — canvas grid + title safe area (pure, no DOM).
// From the "আপনার হাত" spec: 12-column grid, margins, title safe area,
// alignment rules. Works for any canvas size (9:16 phone or 16:9 landscape).

export interface CanvasGrid {
  width: number;
  height: number;
  margin: number;
  columns: number;
  gutter: number;
  colWidth: number;
  /** Title safe area: keep main titles/text inside this box. */
  titleSafe: { left: number; right: number; top: number; bottom: number };
  /** X of the left edge of column i (0-based). */
  colX: (i: number) => number;
  /** Centre x of column i (0-based). */
  colCenterX: (i: number) => number;
  centerX: number;
  centerY: number;
}

const MARGIN_FRAC = 120 / 1920; // spec margin 120px on a 1920-wide canvas
const GUTTER_FRAC = 40 / 1920; // spec gutter 40px on a 1920-wide canvas
const SAFE_FRAC = { left: 96 / 1920, right: 96 / 1920, top: 96 / 1080, bottom: 96 / 1080 };

export function canvasGrid(width: number, height: number): CanvasGrid {
  const margin = Math.round(width * MARGIN_FRAC);
  const gutter = Math.max(8, Math.round(width * GUTTER_FRAC));
  const columns = 12;
  const usable = width - margin * 2 - gutter * (columns - 1);
  const colWidth = usable / columns;
  const colX = (i: number) => margin + i * (colWidth + gutter);
  return {
    width,
    height,
    margin,
    columns,
    gutter,
    colWidth,
    titleSafe: {
      left: Math.round(width * SAFE_FRAC.left),
      right: Math.round(width * (1 - SAFE_FRAC.right)),
      top: Math.round(height * SAFE_FRAC.top),
      bottom: Math.round(height * (1 - SAFE_FRAC.bottom)),
    },
    colX,
    colCenterX: (i: number) => colX(i) + colWidth / 2,
    centerX: width / 2,
    centerY: height / 2,
  };
}

/** Bengali text line height factor from the spec (1.32) with mask padding. */
export const BN_LINE_HEIGHT = 1.32;
/** Extra top/bottom padding (em) so Bengali conjuncts and kar-marks are never cut by masks. */
export const BN_MASK_PADDING_EM = 0.28;
