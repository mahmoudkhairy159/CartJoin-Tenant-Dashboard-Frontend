import { onDashboardLanguageChange } from '@cartjoin/dashboard-core';
import { Observable } from 'rxjs';

/** Emits when the selected API language changes, independent of catalogue loading. */
export const dashboardLanguageChanges = new Observable<void>((subscriber) =>
  onDashboardLanguageChange(() => subscriber.next()),
);
