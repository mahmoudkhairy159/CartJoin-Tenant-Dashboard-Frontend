import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  afterRenderEffect,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { TranslatePipe } from '@ngx-translate/core';
import type { ApexOptions } from 'apexcharts';

@Component({
  selector: 'app-chart-renderer',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatButtonModule, TranslatePipe],
  template: `
    <div #frame [style.min-height.px]="options().chart?.height">
      <div #plot [attr.aria-busy]="state() === 'loading'"></div>
      @if (state() === 'failed') {
        <p role="alert">{{ 'errors.generic' | translate }}</p>
        <button type="button" mat-stroked-button (click)="retry()">
          {{ 'actions.retry' | translate }}
        </button>
      }
    </div>
  `,
})
export class ChartRendererComponent {
  readonly options = input.required<ApexOptions>();
  private readonly frame = viewChild.required<ElementRef<HTMLElement>>('frame');
  private readonly plot = viewChild.required<ElementRef<HTMLElement>>('plot');
  private readonly visible = signal(false);
  private readonly attempt = signal(0);
  protected readonly state = signal<'waiting' | 'loading' | 'ready' | 'failed'>('waiting');

  constructor() {
    const lifetime = inject(DestroyRef);
    afterNextRender(() => {
      if (typeof IntersectionObserver === 'undefined') {
        this.visible.set(true);
        return;
      }
      const observer = new IntersectionObserver((entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          observer.disconnect();
          this.visible.set(true);
        }
      });
      observer.observe(this.frame().nativeElement);
      lifetime.onDestroy(() => observer.disconnect());
    });

    afterRenderEffect((onCleanup) => {
      if (!this.visible()) return;
      this.attempt();
      const options = this.options();
      const element = this.plot().nativeElement;
      const container = element.ownerDocument.createElement('div');
      element.replaceChildren(container);
      this.state.set('loading');
      let active = true;
      let chart: { destroy(): void } | undefined;
      onCleanup(() => {
        active = false;
        chart?.destroy();
        container.remove();
      });
      void import('apexcharts/client')
        .then(async ({ default: ApexCharts }) => {
          if (!active) return;
          const instance = new ApexCharts(container, options);
          chart = instance;
          await instance.render();
          if (active) this.state.set('ready');
        })
        .catch(() => {
          if (active) {
            container.remove();
            this.state.set('failed');
          }
        });
    });
  }

  protected retry(): void {
    this.attempt.update((value) => value + 1);
  }
}
