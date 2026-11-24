import { DatePipe, DOCUMENT } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { TranslatePipe } from '@ngx-translate/core';
import { finalize } from 'rxjs';
import { ApiClient } from '@core/api/api-client.service';
import { Paginated } from '@core/models/paginated.model';
import { EntityCardComponent } from '@shared/components/entity-card/entity-card.component';

interface ExportOperation {
  id: string;
  kind: string;
  status: 'queued' | 'processing' | 'ready' | 'failed' | 'cancelling' | 'cancelled' | 'expired';
  attempts: number;
  retry_of: string | null;
  created_at: string | null;
}

@Component({
  selector: 'app-report-export-operations',
  standalone: true,
  imports: [DatePipe, EntityCardComponent, TranslatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-entity-card [title]="'reportExportOperations.title' | translate">
      <label class="me-2">
        {{ 'reportExportOperations.status' | translate }}
        <select #state (change)="setStatus(state.value)" [disabled]="busy()">
          <option value="">{{ 'reportExportOperations.all' | translate }}</option>
          @for (status of statuses; track status) {
            <option [value]="status">{{ 'reportExportOperations.states.' + status | translate }}</option>
          }
        </select>
      </label>
      <button type="button" class="btn btn-outline-primary mb-3" [disabled]="busy()" (click)="load()">
        {{ 'reportExportOperations.refresh' | translate }}
      </button>
      @if (error()) {
        <p role="alert">{{ 'reportExportOperations.error' | translate }}</p>
      }
      @if (page(); as result) {
        <div class="table-responsive">
          <table class="table align-middle">
            <thead><tr>
              <th scope="col">{{ 'reportExportOperations.operation' | translate }}</th>
              <th scope="col">{{ 'reportExportOperations.created' | translate }}</th>
              <th scope="col">{{ 'reportExportOperations.status' | translate }}</th>
              <th scope="col">{{ 'reportExportOperations.attempts' | translate }}</th>
              <th scope="col">{{ 'reportExportOperations.actions' | translate }}</th>
            </tr></thead>
            <tbody>
              @for (row of result.items; track row.id) {
                <tr>
                  <td>{{ row.kind }} <br /><bdi>{{ row.id }}</bdi>
                    @if (row.retry_of) {
                      <br />{{ 'reportExportOperations.retryOf' | translate }} <bdi>{{ row.retry_of }}</bdi>
                    }
                  </td>
                  <td>{{ row.created_at | date:'medium' }}</td>
                  <td>{{ 'reportExportOperations.states.' + row.status | translate }}</td>
                  <td>{{ row.attempts }}</td>
                  <td>
                    @if (row.status === 'ready') {
                      <button type="button" class="btn btn-outline-primary" [disabled]="busy()" (click)="download(row)">
                        {{ 'reportExportOperations.download' | translate }}
                      </button>
                    } @else if (row.status === 'failed' || row.status === 'cancelled') {
                      <button type="button" class="btn btn-outline-primary" [disabled]="busy()" (click)="act(row, 'retry')">
                        {{ 'reportExportOperations.retry' | translate }}
                      </button>
                    } @else if (row.status === 'queued' || row.status === 'processing') {
                      <button type="button" class="btn btn-outline-danger" [disabled]="busy()" (click)="act(row, 'cancel')">
                        {{ 'reportExportOperations.cancel' | translate }}
                      </button>
                    }
                  </td>
                </tr>
              } @empty {
                <tr><td colspan="5">{{ 'reportExportOperations.empty' | translate }}</td></tr>
              }
            </tbody>
          </table>
        </div>
        @if (result.pagination.next_cursor; as cursor) {
          <button type="button" class="btn btn-outline-primary" [disabled]="busy()" (click)="load(cursor)">
            {{ 'reportExportOperations.next' | translate }}
          </button>
        }
      }
    </app-entity-card>
  `,
})
export class ReportExportOperationsComponent {
  private readonly api = inject(ApiClient);
  private readonly destroyRef = inject(DestroyRef);
  private readonly document = inject(DOCUMENT);
  readonly page = signal<Paginated<ExportOperation> | undefined>(undefined);
  readonly statuses: ExportOperation['status'][] = ['queued', 'processing', 'ready', 'failed', 'cancelling', 'cancelled', 'expired'];
  private status = '';
  readonly busy = signal(false);
  readonly error = signal(false);

  constructor() {
    this.load();
  }

  setStatus(status: string): void {
    this.status = status;
    this.load();
  }

  load(cursor?: string): void {
    this.busy.set(true);
    this.error.set(false);
    this.api.get<Paginated<ExportOperation>>('reports/export-operations', {
      params: { ...(cursor ? { cursor } : {}), ...(this.status ? { status: this.status } : {}) },
    }).pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.busy.set(false)),
    ).subscribe({
      next: (page) => this.page.set(page),
      error: () => this.error.set(true),
    });
  }

  download(row: ExportOperation): void {
    this.busy.set(true);
    this.error.set(false);
    this.api.getBlob(`reports/exports/${row.id}/download`).pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.busy.set(false)),
    ).subscribe({
      next: (blob) => {
        const link = this.document.createElement('a');
        const url = URL.createObjectURL(blob);
        link.href = url;
        link.download = ['search-analytics', 'audit-log'].includes(row.kind) ? `${row.kind}.csv` : `report-${row.id}.json`;
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      },
      error: () => this.error.set(true),
    });
  }

  act(row: ExportOperation, action: 'retry' | 'cancel'): void {
    this.busy.set(true);
    this.error.set(false);
    this.api.post(`reports/export-operations/${row.id}/${action}`).pipe(
      takeUntilDestroyed(this.destroyRef),
    ).subscribe({
      next: () => this.load(),
      error: () => {
        this.busy.set(false);
        this.error.set(true);
      },
    });
  }
}
