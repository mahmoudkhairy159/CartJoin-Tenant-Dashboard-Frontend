import { ChangeDetectionStrategy, Component, input, model } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';
import { DesignLocale } from '../storefront-design.model';

@Component({
  selector: 'app-storefront-preview-controls',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe],
  template: `
    <div class="d-flex flex-wrap gap-2">
      <label class="d-flex flex-column gap-1">
        {{ 'storefront.publications.language' | translate }}
        <select #language class="input-control" [value]="locale()" [disabled]="disabled()"
          (change)="selectLocale(language.value)">
          <option value="en">{{ 'storefront.publications.en' | translate }}</option>
          <option value="ar">{{ 'storefront.publications.ar' | translate }}</option>
        </select>
      </label>
      <label class="d-flex flex-column gap-1">
        {{ 'storefront.publications.windowSize' | translate }}
        <select #size class="input-control" [value]="mobile() ? 'mobile' : 'desktop'" [disabled]="disabled()"
          (change)="mobile.set(size.value === 'mobile')">
          <option value="desktop">{{ 'storefront.publications.desktop' | translate }}</option>
          <option value="mobile">{{ 'storefront.publications.mobile' | translate }}</option>
        </select>
      </label>
    </div>
  `,
})
export class StorefrontPreviewControlsComponent {
  readonly locale = model<DesignLocale>('en');
  readonly mobile = model(false);
  readonly disabled = input(false);

  selectLocale(value: string): void {
    if (value === 'en' || value === 'ar') this.locale.set(value);
  }
}
