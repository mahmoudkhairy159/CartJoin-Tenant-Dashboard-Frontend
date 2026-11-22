import { Injectable, signal } from '@angular/core';

export type RecoveryStep = 'request' | 'verify' | 'reset';

@Injectable({ providedIn: 'root' })
export class PasswordRecoveryStore {
  private readonly emailSignal = signal<string | null>(null);
  private readonly workspaceSignal = signal('');
  private readonly codeSignal = signal<string | null>(null);
  private readonly stepSignal = signal<RecoveryStep>('request');

  readonly email = this.emailSignal.asReadonly();
  readonly workspace = this.workspaceSignal.asReadonly();
  readonly code = this.codeSignal.asReadonly();
  readonly step = this.stepSignal.asReadonly();

  request(email: string, workspace = ''): void {
    this.emailSignal.set(email);
    this.workspaceSignal.set(workspace);
    this.codeSignal.set(null);
    this.stepSignal.set('verify');
  }

  verify(code: string): void {
    this.codeSignal.set(code);
    this.stepSignal.set('reset');
  }

  canAccess(step: RecoveryStep): boolean {
    if (step === 'request') {
      return true;
    }

    if (step === 'verify') {
      return this.emailSignal() !== null;
    }

    return this.emailSignal() !== null && this.codeSignal() !== null;
  }

  clear(): void {
    this.emailSignal.set(null);
    this.workspaceSignal.set('');
    this.codeSignal.set(null);
    this.stepSignal.set('request');
  }
}
