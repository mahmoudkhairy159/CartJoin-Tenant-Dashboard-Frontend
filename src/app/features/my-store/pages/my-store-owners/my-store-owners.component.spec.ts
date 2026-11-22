import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideRouter } from '@angular/router';

import { TenantTypeEnum } from '@domain/enums/tenant-type-enum';
import { MyStoreOwnersComponent } from './my-store-owners.component';
import { apiUrl } from '../../../../../testing/api-url';
import { signInAsOwner, signInWith } from '../../../../../testing/session.stub';
import { provideTranslateStub } from '../../../../../testing/translate.stub';

describe('MyStoreOwnersComponent', () => {
  let fixture: ComponentFixture<MyStoreOwnersComponent>;
  let http: HttpTestingController;

  function setUp(): void {
    TestBed.configureTestingModule({
      imports: [MyStoreOwnersComponent],
      providers: [
        provideRouter([]),
        provideNoopAnimations(),
        provideHttpClient(),
        provideHttpClientTesting(),
        provideTranslateStub(),
      ],
    });
    http = TestBed.inject(HttpTestingController);
  }

  function render(): void {
    fixture = TestBed.createComponent(MyStoreOwnersComponent);
    fixture.detectChanges();
  }

  function find(testId: string): HTMLElement | null {
    return fixture.nativeElement.querySelector(`[data-testid="${testId}"]`);
  }

  function flushStore(owners: { id: number; name: string; email: string }[]): void {
    http.expectOne((r) => r.url === apiUrl('/me')).flush(envelope(tenant(owners)));
  }

  function flushStaff(staff: { id: number; name: string; email: string }[]): void {
    http
      .expectOne((r) => r.url === apiUrl('/tenant-admins'))
      .flush(
        envelope({
          data: staff.map((person) => ({ ...person, image_url: null })),
          pagination: {
            current_page: 1,
            per_page: 100,
            total: staff.length,
            last_page: 1,
            from: 1,
            to: staff.length,
          },
        }),
      );
  }

  it('seeds the selection from the owners embedded in the store payload', () => {
    setUp();
    signInAsOwner();
    render();
    flushStore([{ id: 1, name: 'Sara', email: 'sara@example.com' }]);
    flushStaff([{ id: 1, name: 'Sara', email: 'sara@example.com' }]);
    fixture.detectChanges();

    expect(fixture.componentInstance.selected().map((owner) => owner.id)).toEqual([1]);
    expect(find('owners-selected-chips')).not.toBeNull();
  });

  /**
   * The write replaces the whole set, so an empty selection would leave the
   * store ownerless. The backend's `required|array` does not stop that.
   */
  it('will not save an empty owner set', () => {
    setUp();
    signInAsOwner();
    render();
    flushStore([{ id: 1, name: 'Sara', email: 'sara@example.com' }]);
    flushStaff([{ id: 1, name: 'Sara', email: 'sara@example.com' }]);

    fixture.componentInstance.removeOwner(1);
    fixture.detectChanges();

    expect(fixture.componentInstance.canSave()).toBe(false);
    expect(find('owners-last-owner-blocked')).not.toBeNull();
  });

  it('requires a different eligible owner, a reason and the current password', () => {
    setUp();
    signInAsOwner();
    render();
    flushStore([{ id: 1, name: 'Sara', email: 'sara@example.com' }]);
    flushStaff([
      { id: 1, name: 'Sara', email: 'sara@example.com' },
      { id: 2, name: 'Omar', email: 'omar@example.com' },
    ]);

    expect(fixture.componentInstance.canSave()).toBe(false);

    fixture.componentInstance.selectOwner({
      id: 2,
      name: 'Omar',
      email: 'omar@example.com',
      image_url: null,
    });
    fixture.detectChanges();

    expect(fixture.componentInstance.canSave()).toBe(false);
    fixture.componentInstance.reason.set('Role change');
    fixture.componentInstance.currentPassword.setValue('test-password');
    expect(fixture.componentInstance.canSave()).toBe(true);
  });

  it('treats re-adding a removed owner as no change at all', () => {
    setUp();
    signInAsOwner();
    render();
    flushStore([{ id: 1, name: 'Sara', email: 'sara@example.com' }]);
    flushStaff([{ id: 1, name: 'Sara', email: 'sara@example.com' }]);

    fixture.componentInstance.removeOwner(1);
    fixture.componentInstance.selectOwner({
      id: 1,
      name: 'Sara',
      email: 'sara@example.com',
      image_url: null,
    });

    expect(fixture.componentInstance.ownersChanged()).toBe(false);
    expect(fixture.componentInstance.hasUnsavedChanges()).toBe(false);
  });

  it('hides a candidate that is already an owner', () => {
    setUp();
    signInAsOwner();
    render();
    flushStore([{ id: 1, name: 'Sara', email: 'sara@example.com' }]);
    flushStaff([
      { id: 1, name: 'Sara', email: 'sara@example.com' },
      { id: 2, name: 'Omar', email: 'omar@example.com' },
    ]);

    expect(fixture.componentInstance.filteredCandidates().map((row) => row.id)).toEqual([2]);
  });

  /**
   * The staff list is gated separately. Without it the screen still shows the
   * current owners — they arrive with the store — and only the picker is
   * withheld, so the page degrades to read-only rather than looking broken.
   */
  it('degrades to read-only when the staff list is not permitted', () => {
    setUp();
    signInWith(['my-tenant-management.show', 'my-tenant-management.update-owners']);
    render();
    flushStore([{ id: 1, name: 'Sara', email: 'sara@example.com' }]);
    fixture.detectChanges();

    // No staff request is issued at all when the key is absent.
    http.expectNone((r) => r.url === apiUrl('/tenant-admins'));
    expect(find('owners-cannot-view')).not.toBeNull();
    expect(find('owners-selected-chips')).not.toBeNull();
    expect(find('owners-search')).toBeNull();
  });

  /**
   * The chip's name is a link to the staff record. Clicking it must not also
   * trip the chip's remove handler — `app-entity-link` stops the click.
   */
  it('links an owner chip to the staff record without removing the chip', () => {
    setUp();
    signInAsOwner();
    render();
    flushStore([{ id: 1, name: 'Sara', email: 'sara@example.com' }]);
    flushStaff([{ id: 1, name: 'Sara', email: 'sara@example.com' }]);
    fixture.detectChanges();

    const link: HTMLAnchorElement | null = fixture.nativeElement.querySelector(
      'mat-chip app-entity-link a[href="/tenant-admins/1"]',
    );
    expect(link?.textContent?.trim()).toBe('Sara');

    // Ctrl-click, with the default suppressed: the event still reaches the
    // chip's own handlers, but neither RouterLink nor jsdom navigates, so the
    // spec cannot tear down mid-navigation.
    link?.addEventListener('click', (event) => event.preventDefault(), { once: true });
    link?.dispatchEvent(
      new MouseEvent('click', { bubbles: true, cancelable: true, ctrlKey: true }),
    );
    fixture.detectChanges();

    expect(fixture.componentInstance.selected().map((owner) => owner.id)).toEqual([1]);
  });

  /** Without `tenant-admins.show` the owner name stays readable text. */
  it('renders an owner chip as plain text when the staff record is denied', () => {
    setUp();
    signInWith(['my-tenant-management.show', 'my-tenant-management.update-owners']);
    render();
    flushStore([{ id: 1, name: 'Sara', email: 'sara@example.com' }]);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('mat-chip app-entity-link a')).toBeNull();
    expect(find('owners-selected-chips')?.textContent).toContain('Sara');
  });

  it('says so plainly when the store has no owners yet', () => {
    setUp();
    signInAsOwner();
    render();
    flushStore([]);
    flushStaff([]);
    fixture.detectChanges();

    expect(find('owners-none-assigned')).not.toBeNull();
  });
});

function envelope<T>(data: T) {
  return { success: true, statusCode: 200, data };
}

function tenant(owners: { id: number; name: string; email: string }[]) {
  return {
    id: 1,
    code: 'ACME',
    type: TenantTypeEnum.RETAILER,
    is_active: 1,
    image_url: null,
    name: 'Acme',
    slug: 'acme',
    email: null,
    phone: '+201234567890',
    created_at: '2026-08-01T09:12:44+00:00',
    updated_at: '2026-08-01T09:12:44+00:00',
    translations: [],
    owners: owners.map((owner) => ({ ...owner, image_url: null })),
  };
}
