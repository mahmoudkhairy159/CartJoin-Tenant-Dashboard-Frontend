import { ChartRendererComponent } from './chart-renderer.component';
import { DOCUMENT } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import type {
  ApexAxisChartSeries,
  ApexFill,
  ApexNonAxisChartSeries,
  ApexOptions,
  ApexStroke,
  ApexTooltip,
  ApexYAxis,
} from 'apexcharts';

import { I18nService } from '@core/i18n/i18n.service';
import { ThemeService } from '@core/preferences/theme.service';
import { ChartColorRole, chartColors, resolveChartColors } from '@shared/charts/chart-colors.util';

/** The shapes the dashboards draw. A `line` chart may mix `column` and `area` series. */
export type ChartType = 'area' | 'bar' | 'line' | 'donut';
/** Named series with per-point values, for axis charts; each may set `type: 'column' | 'area'`. */
export type ChartAxisSeries = ApexAxisChartSeries;
/** One value per slice, for a donut. */
export type ChartValueSeries = ApexNonAxisChartSeries;
export type ChartSeries = ChartAxisSeries | ChartValueSeries;
export type ChartLegendPosition = 'top' | 'bottom' | 'none';
export type ChartValueFormatter = (value: number) => string;
export type ChartTooltipFormatter = (
  value: number,
  context: { readonly seriesIndex: number; readonly dataPointIndex: number },
) => string;

/** A value axis: labels on or off, an optional formatter and floor. */
export interface ChartAxisSpec {
  readonly formatter?: ChartValueFormatter;
  readonly showLabels?: boolean;
  readonly min?: number;
  readonly decimalsInFloat?: number;
}

/** Animation timing shared by every chart; motion is off under `prefers-reduced-motion`. */
const ANIMATION_SPEED_MS = 180;
/** ApexCharts 6 renamed its curves; this is the built-in ease-in-out. */
const ANIMATION_EASING = 'easeInOutSine';
const LABEL_FONT_SIZE = '13px';
const LEGEND_FONT_SIZE = '14px';
const DONUT_SIZE = '72%';

type LabelStyle = {
  readonly colors: string;
  readonly fontSize: string;
  readonly fontFamily: string;
};

/**
 * The application's one ApexCharts consumer. Pages describe *what* to draw —
 * a type, the series, categories or labels, semantic colour roles, a few
 * formatters — and every option that decides *how it looks* (typeface, grid,
 * tooltip, legend, animation, theme mode, direction) is built here once, so
 * the dashboards and any future screen render identically.
 *
 * The option object is a `computed()` over the inputs, `ThemeService` and the
 * i18n direction: flipping dark mode or the language re-reads the tokens and
 * re-renders. ApexCharts draws on a canvas that ignores CSS `direction`, so RTL
 * is approximated inside the options — the value axes move to the opposite
 * edge and a top legend aligns to the reading edge — while the plot keeps its
 * left-to-right geometry (mirroring it would move the newest bucket to the
 * left while every label stayed put).
 */
@Component({
  selector: 'app-chart',
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: true,
  imports: [ChartRendererComponent],
  template: '<app-chart-renderer [options]="options()" />',
  styles: `
    :host {
      display: block;
    }

    /* The canvas keeps LTR geometry in Arabic; see the class doc. */
    :host-context(body.rtl-enabled) ::ng-deep .apexcharts-canvas {
      direction: ltr;
    }
  `,
})
export class ChartComponent {
  private readonly theme = inject(ThemeService);
  private readonly i18n = inject(I18nService);
  private readonly document = inject(DOCUMENT);

  readonly type = input.required<ChartType>();
  readonly series = input.required<ChartSeries>();
  /** Slice labels for a donut. */
  readonly labels = input<readonly string[]>([]);
  /** Category-axis labels for an axis chart. */
  readonly categories = input<readonly string[]>([]);
  /** Limits category-axis ticks without removing any plotted buckets. */
  readonly tickAmount = input<number | undefined>(undefined);
  readonly height = input(300);
  /** Semantic roles, one per series — or one per slice/point for a donut or a distributed bar. */
  readonly colors = input<readonly ChartColorRole[]>(['primary']);
  /** Formats the primary value-axis labels. */
  readonly yFormatter = input<ChartValueFormatter | undefined>(undefined);
  /** Formats every tooltip value; receives the series and point it belongs to. */
  readonly tooltipFormatter = input<ChartTooltipFormatter | undefined>(undefined);
  /** Overrides for the primary value axis beyond `yFormatter`. */
  readonly yAxis = input<ChartAxisSpec | undefined>(undefined);
  /** When set, the second series is plotted against its own axis on the opposite edge. */
  readonly secondaryYAxis = input<ChartAxisSpec | undefined>(undefined);
  readonly strokeCurve = input<ApexStroke['curve']>('smooth');
  readonly legend = input<ChartLegendPosition>('bottom');
  /** Bars run left-to-right instead of bottom-to-top. */
  readonly horizontal = input(false);
  /** One colour per bar rather than per series. */
  readonly distributed = input(false);
  /** Shows the slice total in the centre of a donut, under this caption. */
  readonly donutTotalLabel = input<string | undefined>(undefined);

  protected readonly options = computed<ApexOptions>(() => {
    const dark = this.theme.state().appearance === 'dark';
    const rtl = this.i18n.direction() === 'rtl';
    const palette = chartColors();
    // Leave room for complete localized dates at both ends of the SVG plot.
    const labelPadding =
      typeof getComputedStyle === 'function'
        ? Number.parseInt(
            getComputedStyle(this.document.body).getPropertyValue('--appSpace8'),
            10,
          ) || 0
        : 0;
    const type = this.type();
    const axisChart = type !== 'donut';
    const tickAmount = this.tickAmount();
    const series = this.series();
    const legend = this.legend();
    const animate = false; // The route supplies the single entrance; chart updates stay still.
    const labelStyle: LabelStyle = {
      colors: palette.muted,
      fontSize: LABEL_FONT_SIZE,
      fontFamily: 'var(--appFontMono)',
    };
    const donutTotal = this.donutTotalLabel();

    return {
      series,
      chart: {
        type,
        height: this.height(),
        background: 'transparent',
        fontFamily: 'inherit',
        foreColor: palette.text,
        toolbar: { show: false },
        zoom: { enabled: false },
        animations: {
          enabled: animate,
          easing: ANIMATION_EASING,
          speed: ANIMATION_SPEED_MS,
          dynamicAnimation: { enabled: animate, speed: ANIMATION_SPEED_MS },
        },
      },
      theme: { mode: dark ? 'dark' : 'light' },
      colors: resolveChartColors(this.colors(), palette),
      labels: axisChart ? undefined : [...this.labels()],
      stroke: this.stroke(),
      fill: this.fill(),
      markers: {
        size: axisChart
          ? this.axisSeries().map((item) => (item.type === 'column' || type === 'bar' ? 0 : 3))
          : 0,
        hover: { sizeOffset: 1 },
      },
      dataLabels: { enabled: false },
      plotOptions: {
        bar: {
          horizontal: this.horizontal(),
          columnWidth: '35%',
          barHeight: '55%',
          borderRadius: 3,
          borderRadiusApplication: 'end',
          distributed: this.distributed(),
        },
        pie: {
          donut: {
            size: DONUT_SIZE,
            labels: {
              show: donutTotal !== undefined,
              value: { fontSize: '22px', fontWeight: 500, color: palette.text },
              total: {
                show: donutTotal !== undefined,
                label: donutTotal ?? '',
                color: palette.muted,
                formatter: () => String(this.sliceTotal()),
              },
            },
          },
        },
      },
      grid: axisChart
        ? {
            show: true,
            strokeDashArray: 4,
            borderColor: palette.grid,
            padding: { left: labelPadding, right: labelPadding },
          }
        : { show: false },
      // ApexCharts skips overlap detection for explicit tick counts. Thin the
      // mobile labels only, keeping all buckets available to the tooltip.
      responsive:
        axisChart && !this.horizontal() && tickAmount !== undefined && tickAmount > 1
          ? [
              { breakpoint: 768, options: { xaxis: { tickAmount: 2 } } },
              { breakpoint: 390, options: { xaxis: { tickAmount: 1 } } },
            ]
          : [],
      xaxis: {
        categories: [...this.categories()],
        tickAmount,
        labels: { style: labelStyle, rotate: 0, hideOverlappingLabels: true },
        axisBorder: { show: false },
        axisTicks: { show: false },
      },
      yaxis: axisChart ? this.valueAxes(rtl, labelStyle) : undefined,
      legend: {
        show: legend !== 'none' && (axisChart ? series.length > 1 : true),
        position: legend === 'none' ? 'bottom' : legend,
        horizontalAlign: legend === 'top' ? (rtl ? 'right' : 'left') : 'center',
        fontSize: LEGEND_FONT_SIZE,
        labels: { colors: palette.text },
        markers: { shape: 'circle', size: 4, strokeWidth: 0 },
        itemMargin: { horizontal: 8, vertical: 4 },
      },
      tooltip: {
        theme: dark ? 'dark' : 'light',
        shared: axisChart,
        intersect: false,
        fillSeriesColor: false,
        style: { fontSize: LABEL_FONT_SIZE },
        // Only set `y` when there is a formatter. ApexCharts deep-merges the
        // options over its defaults and an explicit `y: undefined` replaces the
        // default `{ formatter, title }` object, so `setLabelFormatters` then
        // throws "Cannot read properties of undefined (reading 'formatter')"
        // and the chart silently renders an empty canvas.
        ...this.tooltipValue(),
      },
    };
  });

  /** Area and line series get a smooth stroke; columns, bars and slices none. */
  private stroke(): ApexStroke {
    const type = this.type();
    if (type === 'donut' || type === 'bar') {
      return { show: true, width: 0 };
    }
    return {
      curve: this.strokeCurve(),
      width: this.axisSeries().map((item) => (item.type === 'column' ? 0 : 2)),
    };
  }

  /** Areas fade towards the grid; everything else is solid. */
  private fill(): ApexFill {
    const type = this.type();
    if (type === 'donut' || type === 'bar') {
      return { type: 'solid' };
    }
    return { type: 'solid', opacity: this.type() === 'area' ? 0.08 : 1 };
  }

  private valueAxes(rtl: boolean, style: LabelStyle): ApexYAxis[] {
    const axis = (
      spec: ChartAxisSpec | undefined,
      formatter: ChartValueFormatter | undefined,
      opposite: boolean,
    ): ApexYAxis => ({
      opposite: rtl ? !opposite : opposite,
      forceNiceScale: true,
      min: spec?.min ?? 0,
      decimalsInFloat: spec?.decimalsInFloat,
      labels: {
        show: spec?.showLabels ?? true,
        showDuplicates: false,
        style,
        formatter: spec?.formatter ?? formatter,
      },
    });
    const [first, second] = this.axisSeries();
    const secondary = this.secondaryYAxis();
    const primary: ApexYAxis = {
      ...axis(this.yAxis(), this.yFormatter(), false),
      seriesName: first?.name,
    };
    if (!secondary || !second) {
      return [primary];
    }
    return [primary, { ...axis(secondary, undefined, true), seriesName: second.name }];
  }

  /** `{ y }` when a tooltip formatter is set, otherwise an empty object (see the call site). */
  private tooltipValue(): { y?: ApexTooltip['y'] } {
    const format = this.tooltipFormatter();
    if (!format) {
      return {};
    }
    return {
      y: {
        formatter: (value: number, opts?: { seriesIndex?: number; dataPointIndex?: number }) =>
          format(value, {
            seriesIndex: opts?.seriesIndex ?? 0,
            dataPointIndex: opts?.dataPointIndex ?? 0,
          }),
      },
    };
  }

  private axisSeries(): ApexAxisChartSeries {
    return this.type() === 'donut' ? [] : (this.series() as ApexAxisChartSeries);
  }

  private sliceTotal(): number {
    if (this.type() !== 'donut') {
      return 0;
    }
    return (this.series() as ApexNonAxisChartSeries).reduce<number>(
      (sum, value) => sum + (typeof value === 'number' ? value : 0),
      0,
    );
  }
}
