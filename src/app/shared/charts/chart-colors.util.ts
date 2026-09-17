/**
 * Theme tokens for ApexCharts, read from `_tokens.scss`'s custom properties at
 * runtime so charts follow the active theme (light/dark) instead of a
 * hardcoded palette. ApexCharts paints on a canvas and cannot read a custom
 * property, so the values are resolved here — from the same
 * `styles/_tokens.scss` every other surface uses — rather than a second
 * palette living in TypeScript.
 *
 * Pages never name a colour: they hand `app-chart` a {@link ChartColorRole}
 * and the wrapper resolves it through {@link chartColors}. The fallbacks only
 * matter outside a browser (unit tests), where no stylesheet is applied.
 */

/** The semantic roles a page may ask a chart to paint with. */
export type ChartColorRole = 'primary' | 'positive' | 'negative' | 'warning' | 'info' | 'muted';

export interface ChartColors extends Record<ChartColorRole, string> {
  readonly primary: string;
  readonly positive: string;
  readonly negative: string;
  readonly warning: string;
  readonly info: string;
  readonly muted: string;
  /** Grid rules and axis borders. */
  readonly grid: string;
  /** Legend and tooltip copy. */
  readonly text: string;
  /** Tooltip background. */
  readonly surface: string;
}

const CHART_FALLBACKS: ChartColors = {
  primary: '#3454d1',
  positive: '#00b69b',
  negative: '#ee368c',
  warning: '#f7931a',
  info: '#2db6f5',
  muted: '#a9a9c8',
  grid: '#edeff5',
  text: '#5b5b98',
  surface: '#ffffff',
};

/** The custom property each entry resolves from. */
const CHART_TOKENS: Readonly<Record<keyof ChartColors, string>> = {
  primary: '--heraBlueColor',
  positive: '--appPositiveColor',
  negative: '--appNegativeColor',
  warning: '--appWarningColor',
  info: '--infoColor',
  muted: '--appMutedTextColor',
  grid: '--appBorderColor',
  text: '--appTextColor',
  surface: '--appElevatedSurfaceColor',
};

/** Reads the current theme's chart palette; safe to call outside a browser. */
export function chartColors(): ChartColors {
  if (typeof getComputedStyle !== 'function' || typeof document === 'undefined') {
    return CHART_FALLBACKS;
  }
  const style = getComputedStyle(document.body);
  const read = (name: keyof ChartColors): string =>
    style.getPropertyValue(CHART_TOKENS[name]).trim() || CHART_FALLBACKS[name];
  return {
    primary: read('primary'),
    positive: read('positive'),
    negative: read('negative'),
    warning: read('warning'),
    info: read('info'),
    muted: read('muted'),
    grid: read('grid'),
    text: read('text'),
    surface: read('surface'),
  };
}

/** Resolves a list of roles against a palette, in order. */
export function resolveChartColors(
  roles: readonly ChartColorRole[],
  colors: ChartColors = chartColors(),
): string[] {
  return roles.map((role) => colors[role]);
}
