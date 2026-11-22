import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

import { AuthService } from '@core/auth/auth.service';
import { AuthCardComponent } from '@shared/components/auth-card/auth-card.component';

@Component({
  selector: 'app-logout',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe, MatButtonModule, RouterLink, AuthCardComponent],
  // Ported from Tagus's `authentication/logout` box, reduced to the blank-page
  // minimum: the demo logos and coffee illustration are licensed media and are
  // not ported. Copy flips from in-flight to settled so the screen never
  // contradicts itself while the redirect is pending.
  templateUrl: './logout.component.html',
})
export class LogoutComponent implements OnInit {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  readonly done = signal(false);

  ngOnInit(): void {
    // `logout()` swallows transport failures and always clears the session, so
    // the redirect must not be conditional on a successful server round-trip.
    this.auth.logout().subscribe({
      next: () => this.finish(),
      error: () => this.finish(),
    });
  }

  private finish(): void {
    this.done.set(true);
    const workspace = this.route.snapshot.queryParamMap.get('workspace');
    void this.router.navigate(['/auth/login'], { queryParams: workspace ? { workspace } : {} });
  }
}
