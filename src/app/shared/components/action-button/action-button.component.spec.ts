import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideNoopAnimations } from '@angular/platform-browser/animations';

import { ActionButtonComponent } from './action-button.component';

describe('ActionButtonComponent', () => {
  let fixture: ComponentFixture<ActionButtonComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ActionButtonComponent],
      providers: [provideNoopAnimations(), provideRouter([])],
    }).compileComponents();

    fixture = TestBed.createComponent(ActionButtonComponent);
    fixture.componentRef.setInput('testId', 'action-btn');
    fixture.componentRef.setInput('icon', 'ri-upload-2-line');
    fixture.detectChanges();
  });

  it('renders a secondary button with icon by default', () => {
    const button = query('button[data-testid="action-btn"]');
    expect(button).not.toBeNull();
    expect(button?.className).toContain('action-button--secondary');
    expect(button?.className).toContain('gray');
    expect(button?.querySelector('i.ri-upload-2-line')).not.toBeNull();
  });

  it('renders primary Create styling when variant is primary', () => {
    fixture.componentRef.setInput('variant', 'primary');
    fixture.componentRef.setInput('icon', 'ri-add-fill');
    fixture.detectChanges();

    const button = query('button[data-testid="action-btn"]');
    expect(button?.className).toContain('action-button--primary');
    expect(button?.className).not.toContain('default-btn');
    expect(button?.className).toContain('tagus');
  });

  it('renders danger styling for destructive actions', () => {
    fixture.componentRef.setInput('variant', 'danger');
    fixture.componentRef.setInput('icon', 'ri-delete-bin-line');
    fixture.detectChanges();

    const button = query('button[data-testid="action-btn"]');
    expect(button?.className).toContain('action-button--danger');
    expect(button?.querySelector('i.ri-delete-bin-line')).not.toBeNull();
  });

  it('renders as a router link when routerLink is set', () => {
    fixture.componentRef.setInput('routerLink', '/admins/new');
    fixture.componentRef.setInput('variant', 'primary');
    fixture.detectChanges();

    expect(query('button[data-testid="action-btn"]')).toBeNull();
    const anchor = query('a[data-testid="action-btn"]') as HTMLAnchorElement | null;
    expect(anchor).not.toBeNull();
    expect(anchor?.getAttribute('href')).toContain('/admins/new');
    expect(anchor?.className).toContain('action-button--primary');
  });

  it('emits clicked for buttons and marks disabled links', () => {
    let clicks = 0;
    fixture.componentInstance.clicked.subscribe(() => {
      clicks += 1;
    });

    query('button[data-testid="action-btn"]')?.click();
    expect(clicks).toBe(1);

    fixture.componentRef.setInput('routerLink', '/admins/new');
    fixture.componentRef.setInput('disabled', true);
    fixture.detectChanges();

    const anchor = query('a[data-testid="action-btn"]') as HTMLAnchorElement;
    expect(anchor.classList.contains('is-disabled')).toBe(true);
    expect(anchor.getAttribute('tabindex')).toBe('-1');
  });

  it('shows a spinner, disables the button and sets aria-busy while loading', () => {
    fixture.componentRef.setInput('loading', true);
    fixture.detectChanges();

    const button = query('button[data-testid="action-btn"]') as HTMLButtonElement;
    expect(button.disabled).toBe(true);
    expect(button.getAttribute('aria-busy')).toBe('true');
    expect(query('mat-spinner')).not.toBeNull();
    expect(query('i.ri-upload-2-line')).toBeNull();
  });

  function query(selector: string): HTMLElement | null {
    return (fixture.nativeElement as HTMLElement).querySelector(selector);
  }
});
