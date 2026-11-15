import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { DetailHeaderComponent } from './detail-header.component';

@Component({
  standalone: true,
  imports: [DetailHeaderComponent],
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
    </app-detail-header>
  `,
})
class DetailHeaderHostComponent {
  readonly initials = signal<string | null>('SA');
}

describe('DetailHeaderComponent', () => {
  let fixture: ComponentFixture<DetailHeaderHostComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [DetailHeaderHostComponent],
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

  function query(selector: string): HTMLElement | null {
    return fixture.nativeElement.querySelector(selector) as HTMLElement | null;
  }

  function text(): string {
    return (fixture.nativeElement as HTMLElement).textContent ?? '';
  }
});
