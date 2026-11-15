import { Injectable, signal } from '@angular/core';

/** Connects the header trigger to the drawer rendered beside the shell. */
@Injectable({ providedIn: 'root' })
export class CustomizerStateService {
  private readonly opened = signal(false);
  readonly open = this.opened.asReadonly();
  private trigger: HTMLElement | null = null;

  toggle(trigger: HTMLElement): void {
    this.trigger = trigger;
    this.opened.update((open) => !open);
  }

  close(): void {
    this.opened.set(false);
  }

  restoreFocus(): void {
    this.trigger?.focus();
    this.trigger = null;
  }
}
