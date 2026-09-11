import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { InfoCardComponent, InfoCardRow } from './info-card.component';

@Component({
  standalone: true,
  imports: [InfoCardComponent],
  template: `
    <app-info-card title="Contact" [rows]="rows">
      <div infoCardRow data-testid="custom-row">
        <dt class="fw-semibold">Phone</dt>
        <dd class="gray-color"><bdi dir="ltr">+201001001001</bdi></dd>
      </div>
      <p data-testid="extra-content">Verified</p>
    </app-info-card>
  `,
})
class InfoCardHostComponent {
  readonly rows: readonly InfoCardRow[] = [{ label: 'Email', value: 'ops@example.com' }];
}

describe('InfoCardComponent', () => {
  let fixture: ComponentFixture<InfoCardHostComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [InfoCardHostComponent] }).compileComponents();
    fixture = TestBed.createComponent(InfoCardHostComponent);
    fixture.detectChanges();
  });

  it('composes entity-card with plain, custom and trailing content slots', () => {
    expect(query('app-entity-card')).not.toBeNull();
    expect(text()).toContain('Contact');
    expect(text()).toContain('Email');
    expect(text()).toContain('ops@example.com');
    expect(query('[data-testid="custom-row"] bdi')?.getAttribute('dir')).toBe('ltr');
    expect(query('[data-testid="extra-content"]')).not.toBeNull();
  });

  function query(selector: string): HTMLElement | null {
    return fixture.nativeElement.querySelector(selector) as HTMLElement | null;
  }

  function text(): string {
    return (fixture.nativeElement as HTMLElement).textContent ?? '';
  }
});
