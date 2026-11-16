import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { MatMenuModule } from '@angular/material/menu';
import { provideTranslateStub } from '../../../../testing/translate.stub';
import { DetailHeaderComponent, DetailHeaderMenuDirective } from './detail-header.component';

@Component({
  standalone: true,
  imports: [DetailHeaderComponent, DetailHeaderMenuDirective, MatMenuModule],
  template: `
    <app-detail-header
      title="Support Agent"
      subtitle="support@example.com"
      [initials]="initials()"
      imageUrl=""
      icon="ri-user-star-line"
    >
      <span detailHeaderChips data-testid="header-chip">Active</span>
      <button detailHeaderActions data-testid="header-action" type="button">Edit</button>
      <ng-template detailHeaderMenu>
        <button mat-menu-item data-testid="overflow-action" (click)="selected.set(true)">
          History
        </button>
      </ng-template>
    </app-detail-header>
  `,
})
class DetailHeaderHostComponent {
  readonly initials = signal<string | null>('SA');
  readonly selected = signal(false);
}

describe('DetailHeaderComponent', () => {
  let fixture: ComponentFixture<DetailHeaderHostComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [DetailHeaderHostComponent],
      providers: [provideTranslateStub()],
    }).compileComponents();
    fixture = TestBed.createComponent(DetailHeaderHostComponent);
    fixture.detectChanges();
  });

  it('renders title, subtitle, initials and both projected slots', () => {
    expect(text()).toContain('Support Agent');
    expect(text()).toContain('support@example.com');
    expect(query('.app-detail-header__avatar')?.textContent?.trim()).toBe('SA');
    expect(query('[data-testid="header-chip"]')).not.toBeNull();
    expect(query('[data-testid="header-action"]')).not.toBeNull();
  });

  it('omits decorative icon tiles when neither an image nor initials are supplied', () => {
    fixture.componentInstance.initials.set(null);
    fixture.detectChanges();

    expect(query('.app-detail-header__avatar--icon .ri-user-star-line')).toBeNull();
  });

  it('opens secondary actions in a menu and closes after selection', async () => {
    expect(document.querySelector('[data-testid="overflow-action"]')).toBeNull();
    const trigger = query('[data-testid="detail-more"]') as HTMLButtonElement;
    expect(trigger.getAttribute('aria-haspopup')).toBe('menu');
    trigger.click();
    fixture.detectChanges();
    await fixture.whenStable();
    const action = document.querySelector('[data-testid="overflow-action"]') as HTMLButtonElement;
    expect(action.getAttribute('role')).toBe('menuitem');
    action.click();
    fixture.detectChanges();
    await fixture.whenStable();
    expect(fixture.componentInstance.selected()).toBe(true);
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
  });

  function query(selector: string): HTMLElement | null {
    return fixture.nativeElement.querySelector(selector) as HTMLElement | null;
  }

  function text(): string {
    return (fixture.nativeElement as HTMLElement).textContent ?? '';
  }
});
