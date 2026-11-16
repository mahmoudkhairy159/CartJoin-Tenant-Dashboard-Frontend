import { HttpContext } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, defer, finalize, map, of, shareReplay, switchMap, tap } from 'rxjs';
import { SessionStore } from '@core/auth/session.store';
import { I18nService } from '@core/i18n/i18n.service';
import { SKIP_FORBIDDEN_TOAST } from '@core/interceptors/error.interceptor';
import { SKIP_GLOBAL_LOADING } from '@core/interceptors/loading.interceptor';
import { Paginated } from '@core/models/paginated.model';
import { DropdownOption } from '@domain/models/dropdown-option.model';

export interface EntitySelectQuery {
  search?: string;
  per_page: number;
}
export type EntitySelectSource = ((
  query: EntitySelectQuery,
) => Observable<Paginated<DropdownOption> | undefined>) & {
  /** Resolve only the label of an existing selection; never add it to the selectable feed. */
  resolve?: (id: number) => Observable<DropdownOption | undefined>;
};

/** Bind an existing show endpoint once on the owning service, preserving feed filters. */
export function withEntityDetails<T extends { id: number; name?: string | null }>(
  source: EntitySelectSource,
  show: (id: number, context: HttpContext) => Observable<T | undefined>,
): EntitySelectSource {
  return Object.assign(source, {
    resolve: (id: number) =>
      show(
        id,
        new HttpContext().set(SKIP_GLOBAL_LOADING, true).set(SKIP_FORBIDDEN_TOAST, true),
      ).pipe(
        map((record) => (record?.name?.trim() ? { id: record.id, name: record.name } : undefined)),
      ),
  });
}

interface OptionCache {
  labels: Map<number, DropdownOption>;
  pending: Map<number, Observable<DropdownOption | undefined>>;
}

/** Label-only cache; lists and editable records are still fetched normally. */
@Injectable({ providedIn: 'root' })
export class EntitySelectOptionsService {
  private readonly session = inject(SessionStore);
  private readonly i18n = inject(I18nService);
  private owner = this.session.credential();
  private language = this.i18n.language();
  private caches = new WeakMap<EntitySelectSource, OptionCache>();

  private cache(source: EntitySelectSource): OptionCache {
    const owner = this.session.credential();
    const language = this.i18n.language();
    if (owner !== this.owner || language !== this.language) {
      this.caches = new WeakMap();
      this.owner = owner;
      this.language = language;
    }
    let cache = this.caches.get(source);
    if (!cache) {
      cache = { labels: new Map(), pending: new Map() };
      this.caches.set(source, cache);
    }
    return cache;
  }

  clear(source: EntitySelectSource): void {
    this.caches.delete(source);
  }
  get(source: EntitySelectSource, id: number): DropdownOption | undefined {
    return this.cache(source).labels.get(id);
  }
  remember(source: EntitySelectSource, options: readonly DropdownOption[]): void {
    const cache = this.cache(source);
    for (const option of options) {
      if (option.name?.trim() && option.name !== `#${option.id}`)
        cache.labels.set(option.id, option);
    }
  }

  resolve(source: EntitySelectSource, id: number): Observable<DropdownOption | undefined> {
    const cache = this.cache(source);
    const known = cache.labels.get(id);
    if (known) return of(known);
    const pending = cache.pending.get(id);
    if (pending) return pending;
    const request = defer(() =>
      source.resolve ? source.resolve(id) : this.resolveFromFeed(source, id),
    ).pipe(
      tap((option) => {
        if (option?.id === id && option.name?.trim() && option.name !== `#${id}`)
          cache.labels.set(id, option);
      }),
      finalize(() => cache.pending.delete(id)),
      shareReplay({ bufferSize: 1, refCount: true }),
    );
    cache.pending.set(id, request);
    return request;
  }

  private resolveFromFeed(
    source: EntitySelectSource,
    id: number,
  ): Observable<DropdownOption | undefined> {
    return source({ per_page: 100 }).pipe(
      switchMap((page) => {
        const items = page?.items ?? [];
        this.remember(source, items);
        if (items.some((item) => item.id === id) || !page || page.pagination.last_page <= 1)
          return of(page);
        return source({ per_page: Math.min(page.pagination.total, 1000) });
      }),
      map((page) => {
        this.remember(source, page?.items ?? []);
        return page?.items.find((item) => item.id === id);
      }),
    );
  }
}
