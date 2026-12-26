import { ChangeDetectionStrategy, Component, input, model, output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { TranslatePipe } from '@ngx-translate/core';

import { HasPermissionDirective } from '@core/authorization/has-permission.directive';
import { ServiceCaseStatus, ServiceCaseStatusValues } from '@domain/enums';
import { ActionButtonComponent } from '@shared/components/action-button/action-button.component';
import { EmptyStateComponent } from '@shared/components/empty-state/empty-state.component';
import { LoadingBlockComponent } from '@shared/components/loading-block/loading-block.component';
import { PaginatorComponent } from '@shared/components/paginator/paginator.component';
import { StatusChipComponent } from '@shared/components/status-chip/status-chip.component';
import { LocalDateTimePipe } from '@shared/pipes/local-date-time.pipe';
import type { OperationsPage, ServiceCase } from './operations.models';

@Component({
  selector: 'app-operations-case-list',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ActionButtonComponent,
    EmptyStateComponent,
    FormsModule,
    HasPermissionDirective,
    LoadingBlockComponent,
    LocalDateTimePipe,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    PaginatorComponent,
    StatusChipComponent,
    TranslatePipe,
  ],
  templateUrl: './operations-case-list.component.html',
  styleUrl: './operations-case-list.component.scss',
})
export class OperationsCaseListComponent {
  readonly cases = input.required<OperationsPage<ServiceCase> | null>();
  readonly loading = input.required<boolean>();
  readonly selectionLocked = input.required<boolean>();
  readonly selectedId = input<number>();
  readonly showFilters = input.required<boolean>();
  readonly filtersApplied = input.required<boolean>();
  readonly search = model('');
  readonly filterStatus = model<ServiceCaseStatus>();
  readonly statusValues = ServiceCaseStatusValues;
  readonly newCase = output<void>();
  readonly selectCase = output<number>();
  readonly loadPage = output<number>();
  readonly clearFilters = output<void>();
}
