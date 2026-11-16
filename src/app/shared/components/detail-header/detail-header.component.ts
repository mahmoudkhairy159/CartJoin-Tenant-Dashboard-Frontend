import { NgTemplateOutlet } from '@angular/common';
import { MatMenuModule } from '@angular/material/menu';
import { MatButtonModule } from '@angular/material/button';
import { TranslatePipe } from '@ngx-translate/core';
import { EntityLinkComponent } from '@shared/components/entity-link/entity-link.component';
import { EntityReference } from '@shared/utils/entity-destinations';
import {
  ChangeDetectionStrategy,
  Component,
  Directive,
  TemplateRef,
  contentChild,
  inject,
  input,
} from '@angular/core';
import { MatCardModule } from '@angular/material/card';

@Directive({ selector: 'ng-template[detailHeaderMenu]', standalone: true })
export class DetailHeaderMenuDirective {
  readonly template = inject(TemplateRef<unknown>);
}

/**
 * Tagus profile/products-customers identity composition scaled for a detail
 * hero. Chips and actions remain feature-owned projected content.
 */
@Component({
  selector: 'app-detail-header',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    MatCardModule,
    EntityLinkComponent,
    MatMenuModule,
    MatButtonModule,
    NgTemplateOutlet,
    TranslatePipe,
  ],
  template: `
    <mat-card class="mb-25 tagus-card app-detail-header">
      <mat-card-content>
        <div class="app-detail-header__identity">
          <div class="app-detail-header__person">
            @if (imageUrl() || initials()) {
              <span
                class="app-detail-header__avatar"
                [class.app-detail-header__avatar--icon]="!imageUrl() && !initials() && !!icon()"
              >
                @if (imageUrl(); as url) {
                  <img [src]="url" alt="" />
                } @else if (initials(); as fallbackInitials) {
                  <span aria-hidden="true">{{ fallbackInitials }}</span>
                } @else if (icon(); as fallbackIcon) {
                  <i [class]="fallbackIcon" aria-hidden="true"></i>
                }
              </span>
            }

            <div class="app-detail-header__headline">
              <h1
                class="fw-medium mb-0 app-detail-header__title"
                [title]="title()"
                [class.app-order-reference]="isIdReference(title())"
                [class.app-reference--muted]="isIdReference(title())"
              >
                <bdi dir="auto">{{ title() }}</bdi>
              </h1>
              @if (subtitle(); as supportingText) {
                <p class="muted-color app-detail-header__subtitle mb-0" [title]="supportingText">
                  @if (subtitleReference(); as reference) {
                    <app-entity-link [type]="reference.type" [id]="reference.id"
                      ><bdi
                        dir="auto"
                        [class.app-reference--muted]="isIdReference(supportingText)"
                        >{{ supportingText }}</bdi
                      ></app-entity-link
                    >
                  } @else {
                    <bdi
                      dir="auto"
                      [class.app-order-reference]="isIdReference(supportingText)"
                      [class.app-reference--muted]="isIdReference(supportingText)"
                      >{{ supportingText }}</bdi
                    >
                  }
                </p>
              }
              <div class="app-detail-header__chips">
                <ng-content select="[detailHeaderChips]" />
              </div>
            </div>
          </div>

          <div class="app-detail-header__actions">
            <ng-content select="[detailHeaderActions]" />
            @if (menu(); as overflow) {
              <button
                type="button"
                mat-stroked-button
                class="app-detail-header__more"
                [matMenuTriggerFor]="moreMenu"
                data-testid="detail-more"
              >
                {{ 'actions.more' | translate }}
                <i class="ri-arrow-down-s-line" aria-hidden="true"></i>
              </button>
              <mat-menu #moreMenu="matMenu" class="app-detail-actions-menu" xPosition="before">
                <ng-container [ngTemplateOutlet]="overflow.template" />
              </mat-menu>
            }
          </div>
        </div>
      </mat-card-content>
    </mat-card>
  `,
})
export class DetailHeaderComponent {
  readonly menu = contentChild(DetailHeaderMenuDirective);
  readonly isIdReference = (value: string): boolean => /^#\S+$/.test(value);
  readonly title = input.required<string>();
  readonly subtitleReference = input<EntityReference | null>(null);
  readonly subtitle = input<string | null>(null);
  readonly imageUrl = input<string | null>(null);
  readonly initials = input<string | null>(null);
  readonly icon = input<string | null>(null);
}
