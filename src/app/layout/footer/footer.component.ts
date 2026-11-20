import { ChangeDetectionStrategy, Component } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';

/** Ported from Tagus's `common/footer/footer.component.html` (`.footer-area`). */
@Component({
  selector: 'app-footer',
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: true,
  imports: [TranslatePipe],
  template: `
    <footer class="footer-area text-center bg-white border-top-radius box-shadow">
      <p>{{ 'nav.footer' | translate }}</p>
    </footer>
  `,
})
export class FooterComponent {}
