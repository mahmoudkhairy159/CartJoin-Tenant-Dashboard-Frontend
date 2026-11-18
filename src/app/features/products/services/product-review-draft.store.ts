import { Injectable } from '@angular/core';

/** Memory scoped to one detail page; never stored in browser storage. */
@Injectable()
export class ProductReviewDraftStore {
  private readonly explanations = new Map<number, string>();

  read(productId: number): string {
    return this.explanations.get(productId) ?? '';
  }
  write(productId: number, message: string): void {
    if (message === '') this.explanations.delete(productId);
    else this.explanations.set(productId, message);
  }
  hasDraft(): boolean {
    return [...this.explanations.values()].some((message) => message.trim().length > 0);
  }
}
