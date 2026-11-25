import { ChangeDetectionStrategy, Component, input, model } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';
import { DesignLocale } from '../storefront-design.model';

@Component({
  selector: 'app-storefront-preview-controls',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe],
  template: `
    <div class="preview-controls">
      <label class="preview-controls__field">
        <span>{{ 'storefront.publications.language' | translate }}</span>
        <select #language class="input-control" [value]="locale()" [disabled]="disabled()"
          (change)="selectLocale(language.value)">
          <option value="en">{{ 'storefront.publications.en' | translate }}</option>
          <option value="ar">{{ 'storefront.publications.ar' | translate }}</option>
        </select>
      </label>
      <label class="preview-controls__field">
        <span>{{ 'storefront.publications.windowSize' | translate }}</span>
        <select #size class="input-control" [value]="mobile() ? 'mobile' : 'desktop'" [disabled]="disabled()"
          (change)="mobile.set(size.value === 'mobile')">
          <option value="desktop">{{ 'storefront.publications.desktop' | translate }}</option>
          <option value="mobile">{{ 'storefront.publications.mobile' | translate }}</option>
        </select>
      </label>
    </div>
  `,
  styles: `
    .preview-controls {
      display: flex;
      flex-wrap: wrap;
      align-items: flex-end;
      gap: var(--appSpace2);
    }

    .preview-controls__field {
      display: flex;
      flex-direction: column;
      gap: var(--appSpace2);
      min-inline-size: 0;
      margin: 0;
      color: var(--appTextColor);
      font-size: var(--appTextSmall);
      line-height: var(--appSpace5);
    }

    .preview-controls__field select {
      margin: 0;
    }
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
