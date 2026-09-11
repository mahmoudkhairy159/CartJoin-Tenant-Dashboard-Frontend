import { Injectable, computed, inject } from '@angular/core';

import { I18nService } from './i18n.service';

@Injectable({ providedIn: 'root' })
export class DirectionService {
  private readonly i18n = inject(I18nService);

  readonly direction = computed(() => this.i18n.direction());
  readonly isRtl = computed(() => this.direction() === 'rtl');
}
