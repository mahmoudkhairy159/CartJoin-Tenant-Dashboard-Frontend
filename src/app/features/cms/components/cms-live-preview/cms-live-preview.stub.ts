import { ChangeDetectionStrategy, Component, input } from '@angular/core';

import { CmsLivePreviewComponent } from './cms-live-preview.component';
import { CmsPreviewDraft, CmsPreviewKind } from './cms-live-preview.model';

/**
 * Test double for `app-cms-live-preview`. The real component opens a preview
 * session over HTTP and posts to an iframe; form specs only care about the
 * draft the form computes, which they read from `liveDraft()` directly.
 */
@Component({
  selector: 'app-cms-live-preview',
  template: '',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CmsLivePreviewStubComponent {
  readonly kind = input.required<CmsPreviewKind>();
  readonly recordId = input<number | null>(null);
  readonly draft = input.required<CmsPreviewDraft>();
}

/** `overrideComponent` metadata that swaps the real preview for the stub. */
export const STUB_LIVE_PREVIEW = {
  remove: { imports: [CmsLivePreviewComponent] },
  add: { imports: [CmsLivePreviewStubComponent] },
};
