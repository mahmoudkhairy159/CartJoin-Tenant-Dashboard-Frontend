import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { StatusChipComponent, StatusChipVariant } from './status-chip.component';

@Component({
  imports: [StatusChipComponent],
  template: `<app-status-chip
    [value]="value()"
    [variant]="variant()"
    [labelMap]="labels"
    [outline]="outline()"
  />`,
})
class Host {
  readonly value = signal<string | number>('shipped');
  readonly variant = signal<StatusChipVariant | null>(null);
  readonly outline = signal(false);
  readonly labels: Record<string | number, string> = { shipped: 'Shipped', 1: 'Active', 0: 'Blocked' };
}

function render() {
  const fixture = TestBed.createComponent(Host);
  fixture.detectChanges();
  return fixture;
}

describe('StatusChipComponent', () => {
  beforeEach(() => TestBed.configureTestingModule({ imports: [Host] }));

  it('resolves the boolean tinyint shorthand to the Tagus badge triad', () => {
    const fixture = render();
    const host = fixture.nativeElement.querySelector('app-status-chip') as HTMLElement;

    fixture.componentInstance.value.set(1);
    fixture.detectChanges();
    expect(host.classList).toContain('app-status-chip--success');
    expect(fixture.nativeElement.querySelector('.badge')?.classList).toContain('delivered');
    expect(fixture.nativeElement.textContent).toContain('Active');

    fixture.componentInstance.value.set(0);
    fixture.detectChanges();
    expect(host.classList).toContain('app-status-chip--danger');
    expect(fixture.nativeElement.querySelector('.badge')?.classList).toContain('outOfStock');
  });

  // A workflow enum with more than five stages used to collapse several
  // distinct states onto the one neutral pill; each lifecycle tone now has its
  // own token pair in `_tokens.scss`.
  it('gives every lifecycle tone its own host class', () => {
    const fixture = render();
    const host = fixture.nativeElement.querySelector('app-status-chip') as HTMLElement;

    for (const tone of ['info', 'progress', 'caution'] as const) {
      fixture.componentInstance.variant.set(tone);
      fixture.detectChanges();
      expect(host.classList).toContain(`app-status-chip--${tone}`);
      // The lifecycle tones are their own thing, not a relabelled triad member.
      expect(fixture.nativeElement.querySelector('.badge')?.classList).not.toContain('delivered');
      expect(fixture.nativeElement.querySelector('.badge')?.classList).not.toContain('outOfStock');
    }
  });

  it('falls back to the raw value when the label map has no entry', () => {
    const fixture = render();
    fixture.componentInstance.value.set('unmapped_state');
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('unmapped_state');
  });

  it('marks a scope chip as outline without changing its tone', () => {
    const fixture = render();
    fixture.componentInstance.variant.set('muted');
    fixture.componentInstance.outline.set(true);
    fixture.detectChanges();
    const host = fixture.nativeElement.querySelector('app-status-chip') as HTMLElement;
    expect(host.classList).toContain('app-status-chip--muted');
    expect(host.classList).toContain('app-status-chip--outline');
  });
});
