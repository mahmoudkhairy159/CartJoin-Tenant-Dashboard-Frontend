import { Directive, TemplateRef, inject, input } from '@angular/core';

export interface DataTableCellContext<T extends object = object> {
  $implicit: T;
  row: T;
}

@Directive({
  selector: 'ng-template[appDataTableCell]',
  standalone: true,
})
export class DataTableCellDirective {
  readonly columnKey = input.required<string>({ alias: 'appDataTableCell' });
  readonly template = inject<TemplateRef<DataTableCellContext>>(TemplateRef);
}
