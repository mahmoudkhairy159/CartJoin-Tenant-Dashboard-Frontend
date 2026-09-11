import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { PageStatus } from '@shared/utils/page-status';
import { provideTranslateStub } from '../../../../testing/translate.stub';
import { DetailPageComponent } from './detail-page.component';

@Component({
  standalone: true,
  imports: [DetailPageComponent],
  template: `
    <app-detail-page
      [status]="status()"
      [refreshing]="refreshing()"
      loadingLabel="Loading record"
      notFoundTitle="Missing record"
      notFoundDescription="The record was not found"
      notFoundActionLabel="Back to list"
      errorTitle="Load failed"
      errorMessage="Try again later"
      retryLabel="Retry"
      (retry)="retryCount.update((count) => count + 1)"
      (notFoundAction)="backCount.update((count) => count + 1)"
    >
      <div detailPageHeader data-testid="detail-header-slot">Header</div>
      <div data-testid="detail-body-slot">Body</div>
    </app-detail-page>
  `,
})
class DetailPageHostComponent {
  readonly status = signal<PageStatus>('loading');
  readonly refreshing = signal(false);
  readonly retryCount = signal(0);
  readonly backCount = signal(0);
}

describe('DetailPageComponent', () => {
  let fixture: ComponentFixture<DetailPageHostComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [DetailPageHostComponent],
      providers: [provideTranslateStub()],
    }).compileComponents();

    fixture = TestBed.createComponent(DetailPageHostComponent);
    fixture.detectChanges();
  });

  it('keeps projected header mounted while the body swaps through page states', () => {
    expect(query('[data-testid="detail-header-slot"]')).not.toBeNull();
    expect(query('[data-testid="detail-body-slot"]')).toBeNull();
    expect(text()).toContain('Loading record');

    fixture.componentInstance.status.set('error');
    fixture.detectChanges();
    expect(query('[data-testid="detail-header-slot"]')).not.toBeNull();
    expect(text()).toContain('Load failed');

    fixture.componentInstance.status.set('ready');
    fixture.detectChanges();
    expect(query('[data-testid="detail-body-slot"]')).not.toBeNull();
  });

  it('keeps ready content mounted and marks the shell busy during refresh', () => {
    fixture.componentInstance.status.set('ready');
    fixture.componentInstance.refreshing.set(true);
    fixture.detectChanges();

    const shell = query('.app-detail-page');
    expect(shell?.classList.contains('is-refreshing')).toBe(true);
    expect(shell?.getAttribute('aria-busy')).toBe('true');
    expect(query('[data-testid="detail-body-slot"]')).not.toBeNull();
  });

  it('forwards not-found and retry actions without changing their copy', () => {
    fixture.componentInstance.status.set('not-found');
    fixture.detectChanges();
    (query('app-not-found-state button') as HTMLButtonElement).click();
    expect(fixture.componentInstance.backCount()).toBe(1);

    fixture.componentInstance.status.set('error');
    fixture.detectChanges();
    (query('app-error-state button') as HTMLButtonElement).click();
    expect(fixture.componentInstance.retryCount()).toBe(1);
    expect(text()).toContain('Try again later');
  });

  function query(selector: string): HTMLElement | null {
    return fixture.nativeElement.querySelector(selector) as HTMLElement | null;
  }

  function text(): string {
    return (fixture.nativeElement as HTMLElement).textContent ?? '';
  }
});
