import { Component, input, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { ApexOptions, NgApexchartsModule } from 'ng-apexcharts';

import { ThemeService } from '@core/preferences/theme.service';
import { provideTranslateStub } from '../../../../testing/translate.stub';
import { ChartComponent, ChartSeries, ChartType } from './chart.component';

/**
 * ApexCharts draws SVG through layout APIs jsdom does not implement, so the
 * inner `apx-chart` is stubbed and the specs assert the option object the
 * wrapper derives — which is the whole contract between a page and the chart.
 */
@Component({
  selector: 'apx-chart',
  standalone: true,
  template: '<span class="apx-stub"></span>',
})
class ApxChartStubComponent {
  readonly series = input<unknown>();
  readonly chart = input<unknown>();
  readonly theme = input<unknown>();
  readonly colors = input<unknown>();
  readonly labels = input<unknown>();
  readonly stroke = input<unknown>();
  readonly fill = input<unknown>();
  readonly markers = input<unknown>();
  readonly dataLabels = input<unknown>();
  readonly plotOptions = input<unknown>();
  readonly grid = input<unknown>();
  readonly xaxis = input<unknown>();
  readonly yaxis = input<unknown>();
  readonly legend = input<unknown>();
  readonly tooltip = input<unknown>();
}

@Component({
  standalone: true,
  imports: [ChartComponent],
  template: `
    <app-chart
      [type]="type()"
      [series]="series()"
      [categories]="categories()"
      [tickAmount]="tickAmount()"
      [colors]="['primary', 'positive']"
    />
  `,
})
class HostComponent {
  readonly type = signal<ChartType>('area');
  readonly series = signal<ChartSeries>([{ name: 'Revenue', data: [1, 2, 3] }]);
  readonly categories = signal(['Mon', 'Tue', 'Wed']);
  readonly tickAmount = signal<number | undefined>(undefined);
}

describe('ChartComponent', () => {
  let fixture: ComponentFixture<HostComponent>;
  const originalMatchMedia = window.matchMedia;

  function configure(reducedMotion = false): void {
    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      writable: true,
      value: (query: string) => ({
        matches: reducedMotion && query.includes('reduced-motion'),
        media: query,
      }),
    });
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      imports: [HostComponent],
      providers: [provideTranslateStub()],
    });
    TestBed.overrideComponent(ChartComponent, {
      remove: { imports: [NgApexchartsModule] },
      add: { imports: [ApxChartStubComponent] },
    });
    TestBed.compileComponents();
    fixture = TestBed.createComponent(HostComponent);
    fixture.detectChanges();
  }

  afterEach(() => {
    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      writable: true,
      value: originalMatchMedia,
    });
  });

  function options(): ApexOptions {
    const chart = fixture.debugElement.query(By.directive(ChartComponent))
      .componentInstance as ChartComponent;
    return chart['options']();
  }

  it('renders an area chart from a series and categories with the shared defaults', () => {
    configure();

    expect(fixture.nativeElement.querySelector('.apx-stub')).not.toBeNull();
    const built = options();
    expect(built.chart?.type).toBe('area');
    expect(built.chart?.height).toBe(300);
    expect(built.chart?.toolbar?.show).toBe(false);
    expect(built.xaxis?.categories).toEqual(['Mon', 'Tue', 'Wed']);
    expect(built.colors).toHaveLength(2);
    expect(built.grid?.strokeDashArray).toBe(4);
    expect(built.dataLabels?.enabled).toBe(false);
    expect(built.chart?.animations?.enabled).toBe(false);
    expect(built.chart?.animations?.speed).toBe(180);
  });

  it('keeps a mixed revenue line visible above narrow order columns', () => {
    configure();
    fixture.componentInstance.type.set('line');
    fixture.componentInstance.series.set([
      { name: 'Revenue', type: 'line', data: [800000, 1200000] },
      { name: 'Orders', type: 'column', data: [2, 3] },
    ]);
    fixture.detectChanges();
    expect(options().stroke?.width).toEqual([2, 0]);
    expect(options().stroke?.curve).toBe('smooth');
    expect(options().markers?.size).toEqual([3, 0]);
    expect(options().plotOptions?.bar?.columnWidth).toBe('35%');
    expect(options().legend?.markers).toMatchObject({ size: 4, strokeWidth: 0 });
  });

  it('limits category ticks and hides overlapping labels without dropping categories', () => {
    configure();
    const categories = Array.from({ length: 24 }, (_, hour) => `${hour}`);
    fixture.componentInstance.categories.set(categories);
    fixture.componentInstance.tickAmount.set(5);
    fixture.detectChanges();

    expect(options().xaxis?.categories).toEqual(categories);
    expect(options().xaxis?.tickAmount).toBe(5);
    expect(options().xaxis?.labels?.hideOverlappingLabels).toBe(true);
  });

  it('follows the appearance toggle into dark mode', () => {
    configure();
    const theme = TestBed.inject(ThemeService);
    theme.update('appearance', 'light');
    fixture.detectChanges();
    expect(options().theme?.mode).toBe('light');
    expect(options().tooltip?.theme).toBe('light');

    theme.toggleAppearance();
    fixture.detectChanges();

    expect(options().theme?.mode).toBe('dark');
    expect(options().tooltip?.theme).toBe('dark');
  });

  it('disables animation when the user prefers reduced motion', () => {
    configure(true);

    expect(options().chart?.animations?.enabled).toBe(false);
  });

  it('hands a donut its labels and no value axes', () => {
    configure();
    fixture.componentInstance.type.set('donut');
    fixture.componentInstance.series.set([3, 4]);
    fixture.detectChanges();

    const built = options();
    expect(built.chart?.type).toBe('donut');
    expect(built.yaxis).toBeUndefined();
    expect(built.grid?.show).toBe(false);
  });
});
