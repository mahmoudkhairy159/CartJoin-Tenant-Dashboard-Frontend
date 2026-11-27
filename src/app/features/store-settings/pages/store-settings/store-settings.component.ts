import { DOCUMENT } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { map, of } from 'rxjs';

import { CanLeaveWithUnsavedChanges } from '@core/guards/unsaved-changes.guard';
import { refreshSettingsOnFocus } from '@core/api/settings-revision';
import { PermissionService } from '@core/authorization/permission.service';
import { SessionStore } from '@core/auth/session.store';
import { I18nService } from '@core/i18n/i18n.service';
import { translatedComputed } from '@core/i18n/translated-computed';
import { ApiError } from '@core/models/api-error.model';
import { ToastService } from '@core/notifications/toast.service';
import { ConfigValueType } from '@domain/enums/config-value-type';
import {
  CURRENCY_SETTING_KEY,
  SHIPPING_ORIGIN_KEYS,
  TenantSettingRow,
  TenantSettings,
  TenantSettingsPayload,
  isShippingOriginKey,
  tenantSettingRows,
  tenantSettingsDiff,
} from '@domain/models/tenant-setting.model';
import { GeoLookupService } from '@features/geo/services/geo-lookup.service';
import { CountriesApiService } from '@features/geo/services/countries-api.service';
import { StatesApiService } from '@features/geo/services/states-api.service';
import { CitiesApiService } from '@features/geo/services/cities-api.service';
import { STOREFRONT_PERMISSIONS } from '@features/storefront/storefront.permissions';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { AlertComponent } from '@shared/components/alert/alert.component';
import { EmptyStateComponent } from '@shared/components/empty-state/empty-state.component';
import { SettingsHistoryComponent } from '@shared/components/settings-history/settings-history.component';
import {
  EntitySelectComponent,
  EntitySelectSource,
} from '@shared/components/entity-select/entity-select.component';
import { ErrorStateComponent } from '@shared/components/error-state/error-state.component';
import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { NotFoundStateComponent } from '@shared/components/not-found-state/not-found-state.component';
import { PageStatus } from '@shared/utils/page-status';
import { downloadBlob } from '@shared/utils/download-blob';
import { STORE_SETTINGS_PERMISSIONS } from '../../store-settings.permissions';
import { StoreSettingsApiService } from '../../services/store-settings-api.service';

const [ORIGIN_COUNTRY, ORIGIN_STATE, ORIGIN_CITY] = SHIPPING_ORIGIN_KEYS;

const STORE_SETTINGS_GROUPS = [
  { id: 'general', label: 'storeSettings.design.languageCurrency' },
  { id: 'shipping', label: 'storeSettings.design.shippingOrigin' },
  { id: 'checkout', label: 'storeSettings.design.checkoutPayouts' },
  { id: 'other', label: 'storeSettings.design.other' },
] as const;

function settingGroup(key: string): (typeof STORE_SETTINGS_GROUPS)[number]['id'] {
  if (key === 'default_locale' || key === CURRENCY_SETTING_KEY) return 'general';
  if (isShippingOriginKey(key)) return 'shipping';
  if (
    key === 'wallet_spend_limit_percent' ||
    key === 'return_window_days' ||
    key === 'payout_hold_days' ||
    key === 'vendor_marketplace_enabled'
  ) {
    return 'checkout';
  }
  return 'other';
}

interface RelationPicker {
  source: EntitySelectSource;
  label?: string;
  placeholder: string;
  parentKey?: string;
  parentHint?: string;
}

/**
 * The store's settings, rendered from the API's own description of them.
 *
 * `GET /settings` returns every entry with its `type`, `display_name` and
 * `writable` flag, built from the backend's `settings_registry` at request
 * time — so this screen **iterates whatever it is sent** rather than declaring
 * a key list. A registry key added server-side appears here with no frontend
 * change; one that stops being tenant-writable goes read-only on its own.
 *
 * That is also why the controls are plain `[(ngModel)]` rather than a reactive
 * form: the field set is not known until the response arrives, and a
 * `FormGroup` rebuilt per response would buy nothing over a value map.
 *
 * ⚠️ **Only changed keys are sent.** `UpdateTenantSettingRequest` refuses an
 * empty payload with a 422, and refuses a non-writable key *by name* rather
 * than ignoring it — so the diff drops unchanged keys, and the screen refuses
 * to submit when nothing changed.
 *
 * ⚠️ **The three shipping-origin ids are validated as a unit** (state must
 * belong to the country, city to the state), so changing one sends all three.
 *
 * ⚠️ **A missing settings row is a 404, never an implicit create** — hence a
 * not-found state rather than a blank form that could not save.
 *
 * ⚠️ **A 422 here is keyed by setting key.** `ValidatesRegistryPayload` adds
 * each refusal under the key it refused — `currency_id`, `shipping_origin_*`,
 * or the `not-tenant-writable` message under the offending key itself — which
 * is exactly how the fields on this screen are keyed. There is no `FormGroup`
 * to map them onto, so they are held in a signal and rendered beside the row
 * they name; `empty-payload` and any other unkeyed refusal stay in the summary.
 *
 * Known relation keys use reference pickers. Other registry keys continue to
 * render by the type supplied by the API.
 */
@Component({
  selector: 'app-store-settings',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    RouterLink,
    TranslatePipe,
    MatButtonModule,
    MatCardModule,
    MatCheckboxModule,
    ActionButtonComponent,
    AlertComponent,
    EmptyStateComponent,
    EntitySelectComponent,
    ErrorStateComponent,
    HasPermissionDirective,
    LoadingBlockComponent,
    NotFoundStateComponent,
    SettingsHistoryComponent,
  ],
  templateUrl: './store-settings.component.html',
  styleUrl: './store-settings.component.scss',
})
export class StoreSettingsComponent implements CanLeaveWithUnsavedChanges {
  private readonly api = inject(StoreSettingsApiService);
  private readonly geo = inject(GeoLookupService);
  private readonly countriesApi = inject(CountriesApiService);
  private readonly statesApi = inject(StatesApiService);
  private readonly citiesApi = inject(CitiesApiService);
  private readonly toast = inject(ToastService);
  private readonly i18n = inject(I18nService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly document = inject(DOCUMENT);
  private readonly permissionService = inject(PermissionService);
  private readonly session = inject(SessionStore);

  readonly permissions = STORE_SETTINGS_PERMISSIONS;
  readonly guestCheckoutPermission = STOREFRONT_PERMISSIONS.settings;
  readonly valueTypes = ConfigValueType;

  readonly status = signal<PageStatus>('loading');
  readonly errorMessage = signal('errors.generic');
  readonly formError = signal<string | null>(null);
  /** 422 messages keyed by setting key, so each lands beside its own control. */
  private readonly fieldErrors = signal<Readonly<Record<string, string>>>({});
  readonly saving = signal(false);
  readonly exporting = signal(false);
  readonly settingsRevision = signal<string | null>(null);
  readonly revisionConflict = signal(false);
  readonly canManage = computed(() =>
    this.permissionService.has(this.session.tenantAdmin()?.role, STORE_SETTINGS_PERMISSIONS.manage),
  );

  private readonly record = signal<TenantSettings | null>(null);
  /** The edited values, keyed the way the payload is. */
  private readonly values = signal<TenantSettingsPayload>({});
  private readonly dirty = signal(false);

  readonly dash = translatedComputed(() => this.i18n.instant('storeSettings.emptyValue'));

  readonly rows = computed(() =>
    tenantSettingRows(this.record()).filter((row) => row.key !== 'allow_guest_checkout'),
  );
  readonly writableRows = computed(() => this.rows().filter((row) => row.writable));
  readonly readOnlyRows = computed(() => this.rows().filter((row) => !row.writable));
  readonly writableGroups = computed(() => {
    const rows = this.writableRows();
    return STORE_SETTINGS_GROUPS.map((group) => ({
      ...group,
      rows: rows.filter(({ key }) => settingGroup(key) === group.id),
    })).filter((group) => group.rows.length > 0);
  });
  readonly rowLabels = translatedComputed(() =>
    new Map(this.rows().map((row) => {
      const key = `storeSettings.settingNames.${row.key}`;
      const label = this.i18n.instant(key);
      return [row.key, label === key ? row.display_name : label];
    })),
  );
  readonly labelFor = (row: TenantSettingRow): string => this.rowLabels().get(row.key) ?? row.display_name;

  readonly relationPickers: Readonly<Partial<Record<string, RelationPicker>>> = {
    [CURRENCY_SETTING_KEY]: {
      source: (query) => this.api.currencyOptions(query),
      placeholder: 'filters.selectPlaceholder',
    },
    [ORIGIN_COUNTRY]: {
      label: 'storeSettings.fields.shippingOriginCountry',
      source: Object.assign((query: Parameters<EntitySelectSource>[0]) => this.geo.countries(query), {
        resolve: (id: number) => this.countriesApi.show(id).pipe(map((row) => row && { id: row.id, name: row.name })),
      }),
      placeholder: 'geo.cascade.countryPlaceholder',
    },
    [ORIGIN_STATE]: {
      label: 'storeSettings.fields.shippingOriginState',
      parentKey: ORIGIN_COUNTRY,
      parentHint: 'geo.cascade.chooseCountryFirst',
      placeholder: 'geo.cascade.statePlaceholder',
      source: Object.assign((query: Parameters<EntitySelectSource>[0]) => {
        const countryId = this.relationId(ORIGIN_COUNTRY);
        return countryId === null ? of(undefined) : this.geo.states({ ...query, countryId });
      }, {
        resolve: (id: number) => this.statesApi.show(id).pipe(map((row) => row && { id: row.id, name: row.name })),
      }),
    },
    [ORIGIN_CITY]: {
      label: 'storeSettings.fields.shippingOriginCity',
      parentKey: ORIGIN_STATE,
      parentHint: 'geo.cascade.chooseStateFirst',
      placeholder: 'geo.cascade.cityPlaceholder',
      source: Object.assign((query: Parameters<EntitySelectSource>[0]) => {
        const stateId = this.relationId(ORIGIN_STATE);
        const countryId = this.relationId(ORIGIN_COUNTRY);
        return stateId === null || countryId === null
          ? of(undefined)
          : this.geo.cities({ ...query, countryId, stateId });
      }, {
        resolve: (id: number) => this.citiesApi.show(id).pipe(map((row) => row && { id: row.id, name: row.name })),
      }),
    },
  };

  constructor() {
    this.reload();
    refreshSettingsOnFocus(
      () => this.status() === 'ready' && !this.dirty() && !this.saving() && !this.revisionConflict(),
      () => this.reload(true),
    );
  }

  hasUnsavedChanges(): boolean {
    return this.dirty();
  }

  /** Indicate pending changes next to the actions that resolve them. */
  isDirty(): boolean {
    return this.dirty();
  }

  /** The server's message for one setting key, if the 422 named it. */
  fieldError(key: string): string | null {
    return this.fieldErrors()[key] ?? null;
  }

  reload(refresh = false): void {
    if (refresh) this.api.invalidate();
    this.status.set('loading');
    this.formError.set(null);
    this.fieldErrors.set({});

    this.api
      .show((revision) => this.settingsRevision.set(revision))
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (settings) => {
          if (!settings) {
            this.status.set('not-found');
            return;
          }
          this.record.set(settings);
          this.values.set(
            Object.fromEntries(
              Object.entries(settings.settings).map(([key, entry]) => [key, entry.value]),
            ),
          );
          this.dirty.set(false);
          this.revisionConflict.set(false);
          this.status.set('ready');
        },
        error: (error: ApiError) => {
          // A tenant with no settings row gets 404; there is no create route,
          // so an empty form would be a dead end.
          if (error.statusCode === 404) {
            this.status.set('not-found');
            return;
          }
          this.errorMessage.set(error.message || 'errors.generic');
          this.status.set('error');
        },
      });
  }

  valueOf(key: string): string | number | boolean | null {
    return this.values()[key] ?? null;
  }

  booleanOf(key: string): boolean {
    return this.values()[key] === true;
  }

  /** Read-only entries are shown as text, so their value needs formatting. */
  displayValue(row: TenantSettingRow): string {
    if (row.value === null || row.value === '') {
      return this.dash();
    }
    if (typeof row.value === 'boolean') {
      return this.i18n.instant(row.value ? 'status.active' : 'status.inactive');
    }
    return String(row.value);
  }

  readonly relationId = (key: string): number | null => {
    const value = this.valueOf(key);
    const id = typeof value === 'string' || typeof value === 'number' ? Number(value) : 0;
    return Number.isSafeInteger(id) && id > 0 ? id : null;
  };

  readonly setRelation = (key: string, id: number | null): void => {
    if (id === this.relationId(key)) {
      return;
    }

    const changes: TenantSettingsPayload = { [key]: id };
    const originIndex = SHIPPING_ORIGIN_KEYS.findIndex((field) => field === key);
    if (originIndex !== -1) {
      for (const childKey of SHIPPING_ORIGIN_KEYS.slice(originIndex + 1)) {
        if (this.record()?.settings[childKey]?.writable) {
          changes[childKey] = null;
        }
      }
    }

    this.updateValues(changes);
  };

  setValue(key: string, value: string | number | boolean | null): void {
    this.updateValues({ [key]: value });
  }

  private updateValues(changes: TenantSettingsPayload): void {
    this.values.update((current) => ({ ...current, ...changes }));
    this.dirty.set(Object.keys(tenantSettingsDiff(this.record(), this.values())).length > 0);
    if (!this.revisionConflict()) this.formError.set(null);
    this.fieldErrors.update((errors) =>
      Object.fromEntries(Object.entries(errors).filter(([key]) => !Object.hasOwn(changes, key))),
    );
  }

  setNumber(key: string, raw: string): void {
    const trimmed = raw.trim();
    if (trimmed === '') {
      // Every numeric key in the tenant scope is `nullable` or `sometimes`, so
      // an empty field is "not set" rather than zero.
      this.setValue(key, null);
      return;
    }

    const parsed = Number(trimmed);
    this.setValue(key, Number.isFinite(parsed) ? parsed : raw);
  }

  save(): void {
    if (this.saving() || this.revisionConflict()) {
      return;
    }

    const diff = this.buildPayload();

    // An empty payload is a 422 (`empty-payload`), so it is refused here.
    if (Object.keys(diff).length === 0) {
      this.formError.set('storeSettings.errors.nothingToSave');
      return;
    }

    this.saving.set(true);
    this.formError.set(null);
    this.fieldErrors.set({});

    this.api
      .update(diff, { revision: this.settingsRevision() })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.saving.set(false);
          this.dirty.set(false);
          this.toast.success('storeSettings.saved');
          // The route answers a message, not the settings, and `timezone` and
          // `tax_rate` are derived server-side — so the only way to show the
          // new state is to read it again.
          this.reload();
        },
        error: (error: ApiError) => {
          this.saving.set(false);
          if (error.statusCode === 409) {
            this.revisionConflict.set(true);
            this.formError.set('settingsRevision.conflict');
            return;
          }
          // 422s here are keyed by setting key, which is exactly what the
          // fields are keyed by — so each one is rendered beside its own
          // control and only what is left over falls back to the summary.
          const unkeyed = this.applyFieldErrors(error);
          this.formError.set(unkeyed ? error.message || 'errors.generic' : null);
        },
      });
  }

  /**
   * Splits a 422 into per-setting messages. Returns whether anything was left
   * over for the page summary — an `empty-payload` refusal has no key at all,
   * and a key the response names but this screen does not render must not
   * disappear silently.
   */
  private applyFieldErrors(error: ApiError): boolean {
    if (error.statusCode !== 422 || !error.errors) {
      return true;
    }

    const rendered = new Set(this.writableRows().map((row) => row.key));
    const mapped: Record<string, string> = {};
    let leftover = false;

    for (const [key, messages] of Object.entries(error.errors)) {
      const message = Array.isArray(messages) ? messages[0] : messages;
      if (typeof message !== 'string') {
        leftover = true;
        continue;
      }
      if (rendered.has(key)) {
        mapped[key] = message;
      } else {
        leftover = true;
      }
    }

    this.fieldErrors.set(mapped);
    return leftover || Object.keys(mapped).length === 0;
  }

  /**
   * The changed writable keys, plus the whole shipping-origin trio whenever
   * any of it moved — `ValidatesShippingOrigin` checks the three together and
   * rejects a partial chain.
   */
  private buildPayload(): TenantSettingsPayload {
    const diff = tenantSettingsDiff(this.record(), this.values());
    const settings = this.record()?.settings ?? {};

    const touchedOrigin = Object.keys(diff).some(isShippingOriginKey);
    if (touchedOrigin) {
      for (const [key, entry] of Object.entries(settings)) {
        if (isShippingOriginKey(key) && entry.writable) {
          diff[key] = this.values()[key] ?? null;
        }
      }
    }

    return diff;
  }

  /**
   * Saves the snapshot as a `.json` file.
   *
   * `GET /settings/export` answers JSON rather than a download, and the shape
   * is deliberately the one the platform admin's import accepts — so it is
   * written out verbatim rather than flattened to CSV.
   */
  exportSnapshot(): void {
    if (this.exporting()) {
      return;
    }

    this.exporting.set(true);
    this.api
      .export()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (snapshot) => {
          this.exporting.set(false);

          if (!snapshot) {
            this.toast.error('errors.generic');
            return;
          }

          downloadBlob(
            new Blob([JSON.stringify(snapshot, null, 2)], { type: 'application/json' }),
            `store-settings-${new Date().toISOString().slice(0, 10)}.json`,
            this.document,
          );
          this.toast.success('storeSettings.export.success');
        },
        error: (error: ApiError) => {
          this.exporting.set(false);
          this.toast.error(error.message);
        },
      });
  }
}
