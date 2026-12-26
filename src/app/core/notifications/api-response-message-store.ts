import { Injectable } from '@angular/core';

const RECENT_MESSAGE_TTL_MS = 2500;

interface StoredMessage {
  readonly message: string;
  readonly storedAt: number;
}

@Injectable({ providedIn: 'root' })
export class ApiResponseMessageStore {
  private latest: StoredMessage | null = null;

  remember(message: unknown): void {
    const trimmed = typeof message === 'string' ? message.trim() : '';
    if (!trimmed) {
      return;
    }
    this.latest = {
      message: trimmed,
      storedAt: Date.now(),
    };
  }

  consume(fallback: string): string {
    const latest = this.latest;
    if (latest === null) {
      return fallback;
    }

    this.latest = null;
    return Date.now() - latest.storedAt <= RECENT_MESSAGE_TTL_MS ? latest.message : fallback;
  }
}
