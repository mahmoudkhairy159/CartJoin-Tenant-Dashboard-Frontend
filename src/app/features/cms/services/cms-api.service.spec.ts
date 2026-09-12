import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { CmsPageStatus } from '@domain/enums/cms-page-status';
import { ContentBlockType } from '@domain/enums/content-block-type';
import { NavigationMenuItemLinkType } from '@domain/enums/navigation-menu-item-link-type';
import {
  canTransitionCmsPage,
  cmsPageTransitions,
  navigationItemLinkKind,
} from '@domain/models/cms.model';
import {
  CmsPagesApiService,
  ContentBlocksApiService,
  NavigationMenusApiService,
} from './cms-api.service';
import { contentExcerpt } from '../pages/cms-views';
import { apiUrl } from '../../../../testing/api-url';

describe('CmsPagesApiService', () => {
  let service: CmsPagesApiService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(CmsPagesApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  /** Every CMS route sits under the module's own `/cms` prefix. */
  it('lists under the cms prefix, with no tenant scope', () => {
    service.listRecords({ search: 'terms', status: CmsPageStatus.PUBLISHED }).subscribe();

    const request = http.expectOne((r) => r.url === apiUrl('cms/pages') && r.method === 'GET');
    expect(request.request.params.get('search')).toBe('terms');
    expect(request.request.params.get('status')).toBe(String(CmsPageStatus.PUBLISHED));
    expect(request.request.params.has('tenantId')).toBe(false);
    expect(request.request.headers.has('X-Tenant-ID')).toBe(false);
    request.flush(page());
  });

  /**
   * The reason this spec exists: publish and archive are POST with no body,
   * while the generic transition is PATCH with one — and `status` is never part
   * of the create or update payload.
   */
  it('uses each lifecycle route as declared', () => {
    service.publish(7).subscribe();
    const publish = expectOne('cms/pages/7/publish', 'POST');
    expect(publish.request.body).toBeNull();
    publish.flush(message());

    service.archive(7).subscribe();
    expectOne('cms/pages/7/archive', 'POST').flush(message());

    service.transitionStatus(7, { status: CmsPageStatus.DRAFT }).subscribe();
    const transition = expectOne('cms/pages/7/status', 'PATCH');
    expect(transition.request.body).toEqual({ status: CmsPageStatus.DRAFT });
    transition.flush(message());
  });

  it('never sends a status with a page payload', () => {
    service
      .createRecord({ slug: 'terms', en: { title: 'Terms' }, ar: { title: 'الشروط' } })
      .subscribe();

    const request = expectOne('cms/pages', 'POST');
    expect(request.request.body).not.toHaveProperty('status');
    expect(request.request.body).not.toHaveProperty('tenant_id');
    request.flush(envelope({ id: 1 }));
  });

  /** No `list-dropdown` on this guard, so the picker projects the list. */
  it('builds link options from the page list', () => {
    let options: readonly { id: number; name: string }[] = [];
    service.optionsSource({ search: 'ab' }).subscribe((result) => {
      options = result?.items ?? [];
    });

    const request = expectOne('cms/pages', 'GET');
    expect(request.request.params.get('search')).toBe('ab');
    request.flush(
      envelope({
        data: [
          { id: 4, title: 'About', slug: 'about' },
          { id: 5, title: null, slug: null },
        ],
        meta: { current_page: 1, last_page: 1, per_page: 100, total: 2 },
      }),
    );

    expect(options).toEqual([
      { id: 4, name: 'About (about)' },
      { id: 5, name: '#5' },
    ]);
  });

  function expectOne(path: string, method: string) {
    return http.expectOne((r) => r.url === apiUrl(path) && r.method === method);
  }
});

describe('ContentBlocksApiService', () => {
  let service: ContentBlocksApiService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(ContentBlocksApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('filters on type and activity, and toggles with PATCH', () => {
    service.listRecords({ type: ContentBlockType.MARKDOWN, isActive: 1 }).subscribe();
    const list = http.expectOne(
      (r) => r.url === apiUrl('cms/content-blocks') && r.method === 'GET',
    );
    expect(list.request.params.get('type')).toBe(String(ContentBlockType.MARKDOWN));
    expect(list.request.params.get('isActive')).toBe('1');
    list.flush(page());

    service.toggleActive(3).subscribe();
    http
      .expectOne(
        (r) => r.url === apiUrl('cms/content-blocks/3/toggle-is-active') && r.method === 'PATCH',
      )
      .flush(message());
  });
});

describe('NavigationMenusApiService', () => {
  let service: NavigationMenusApiService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(NavigationMenusApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  /**
   * `items` is a whole-set replacement server-side, so it is passed through
   * exactly as the editor built it — including an empty array, which clears
   * the menu rather than leaving it alone.
   */
  it('sends the item set verbatim', () => {
    service
      .updateRecord(2, {
        location: 'header',
        en: { name: 'Header' },
        ar: { name: 'الترويسة' },
        items: [
          {
            id: 9,
            label: 'About',
            entity_type: NavigationMenuItemLinkType.CMS_PAGE,
            entity_id: 4,
            url: null,
            parent_id: null,
            sort_order: 0,
            target: '_self',
            is_active: 1,
          },
        ],
      })
      .subscribe();

    const request = http.expectOne(
      (r) => r.url === apiUrl('cms/navigation-menus/2') && r.method === 'PUT',
    );
    expect(request.request.body.items).toHaveLength(1);
    expect(request.request.body.items[0]).toEqual({
      id: 9,
      label: 'About',
      entity_type: NavigationMenuItemLinkType.CMS_PAGE,
      entity_id: 4,
      url: null,
      parent_id: null,
      sort_order: 0,
      target: '_self',
      is_active: 1,
    });
    expect(request.request.body).not.toHaveProperty('tenant_id');
    request.flush(envelope({ id: 2 }));
  });
});

describe('CMS page lifecycle rules', () => {
  /** Mirrors `CmsPageStatus::allowedTransitions()`. */
  it('offers only the moves the server accepts', () => {
    expect(cmsPageTransitions(CmsPageStatus.DRAFT)).toEqual([
      CmsPageStatus.PUBLISHED,
      CmsPageStatus.ARCHIVED,
    ]);
    expect(cmsPageTransitions(CmsPageStatus.PUBLISHED)).toEqual([CmsPageStatus.ARCHIVED]);
    // Archived returns to draft — the restore path, not straight to published.
    expect(cmsPageTransitions(CmsPageStatus.ARCHIVED)).toEqual([CmsPageStatus.DRAFT]);
    expect(cmsPageTransitions(null)).toEqual([]);

    expect(canTransitionCmsPage(CmsPageStatus.ARCHIVED, CmsPageStatus.PUBLISHED)).toBe(false);
    expect(canTransitionCmsPage(CmsPageStatus.ARCHIVED, CmsPageStatus.DRAFT)).toBe(true);
  });
});

describe('navigation item link shape', () => {
  it('reads the shape the API infers from the stored columns', () => {
    expect(
      navigationItemLinkKind({ entity_type: NavigationMenuItemLinkType.CATEGORY, url: null }),
    ).toBe('entity');
    expect(navigationItemLinkKind({ entity_type: null, url: 'https://example.com' })).toBe(
      'external',
    );
    expect(navigationItemLinkKind({ entity_type: null, url: null })).toBe('none');
  });
});

describe('contentExcerpt', () => {
  /** A block may hold markup; a list cell renders text. */
  it('strips markup and collapses whitespace', () => {
    expect(contentExcerpt('<p>Hello  <strong>world</strong></p>', '—')).toBe('Hello world');
  });

  it('falls back when there is nothing to show', () => {
    expect(contentExcerpt('<p><br></p>', '—')).toBe('—');
    expect(contentExcerpt(null, '—')).toBe('—');
  });

  it('cuts a long excerpt off with an ellipsis', () => {
    const excerpt = contentExcerpt('a'.repeat(400), '—');
    expect(excerpt.endsWith('…')).toBe(true);
    expect(excerpt.length).toBeLessThan(400);
  });
});

function envelope<T>(data: T) {
  return { success: true, statusCode: 200, data };
}

function message() {
  return { success: true, statusCode: 200, message: 'ok' };
}

function page() {
  return envelope({ data: [], meta: { current_page: 1, last_page: 1, per_page: 15, total: 0 } });
}
