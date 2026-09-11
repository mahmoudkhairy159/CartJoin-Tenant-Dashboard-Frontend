import { NgComponentOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  Injector,
  Type,
  computed,
  effect,
  inject,
  input,
  signal,
} from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';
import { RELATED_LIST_SCOPE, RelatedListTab } from '@shared/utils/related-list';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';

@Component({
  selector: 'app-related-list',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NgComponentOutlet, TranslatePipe, LoadingBlockComponent, ErrorStateComponent],
  template: `
    <div class="app-detail-tabs__panel">
      @if (failed()) {
        <app-error-state
          [title]="'errors.generic' | translate"
          [message]="'errors.generic' | translate"
          [retryLabel]="'actions.retry' | translate"
          (retry)="retry.update(increment)"
        />
      } @else if (component(); as loaded) {
        <ng-container
          *ngComponentOutlet="loaded; injector: scopedInjector(); inputs: tab().inputs"
        />
      } @else {
        <app-loading-block [label]="'relationships.loading' | translate" />
      }
    </div>
  `,
})
export class RelatedListComponent {
  private readonly injector = inject(Injector);
  readonly tab = input.required<RelatedListTab>();
  readonly component = signal<Type<unknown> | null>(null);
  readonly failed = signal(false);
  readonly retry = signal(0);
  readonly increment = (value: number) => value + 1;
  readonly scopedInjector = computed(() =>
    Injector.create({
      parent: this.injector,
      providers: [{ provide: RELATED_LIST_SCOPE, useValue: this.tab().scope }],
    }),
  );
  constructor() {
    effect((onCleanup) => {
      const tab = this.tab();
      this.retry();
      let active = true;
      onCleanup(() => {
        active = false;
      });
      this.component.set(null);
      this.failed.set(false);
      tab
        .load()
        .then((component) => {
          if (active) this.component.set(component);
        })
        .catch(() => {
          if (active) this.failed.set(true);
        });
    });
  }
}
