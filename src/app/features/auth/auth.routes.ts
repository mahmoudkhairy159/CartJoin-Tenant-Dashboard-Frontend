import { Routes } from '@angular/router';

import { guestGuard } from '@core/guards/guest.guard';
import { recoveryStepGuard } from '@core/guards/recovery-step.guard';
import { AuthLayoutComponent } from '@layout/auth-layout/auth-layout.component';

export const authRoutes: Routes = [
  {
    path: '',
    component: AuthLayoutComponent,
    children: [
      {
        path: '',
        pathMatch: 'full',
        redirectTo: 'login',
      },
      {
        path: 'login',
        canMatch: [guestGuard],
        loadComponent: () =>
          import('./pages/login/login.component').then((module) => module.LoginComponent),
        data: { title: 'auth.login.title' },
      },
      {
        path: 'accept-invitation',
        loadComponent: () => import('./pages/accept-invitation/accept-invitation.component').then(
          (module) => module.AcceptInvitationComponent,
        ),
        data: { title: 'auth.invitation.title' },
      },
      {
        path: 'forgot-password',
        canMatch: [guestGuard],
        loadComponent: () =>
          import('./pages/forgot-password/forgot-password.component').then(
            (module) => module.ForgotPasswordComponent,
          ),
        data: { title: 'auth.recovery.request.title' },
      },
      {
        path: 'verify-code',
        canMatch: [guestGuard, recoveryStepGuard('verify')],
        loadComponent: () =>
          import('./pages/verify-code/verify-code.component').then(
            (module) => module.VerifyCodeComponent,
          ),
        data: { title: 'auth.recovery.verify.title' },
      },
      {
        path: 'reset-password',
        canMatch: [guestGuard, recoveryStepGuard('reset')],
        loadComponent: () =>
          import('./pages/reset-password/reset-password.component').then(
            (module) => module.ResetPasswordComponent,
          ),
        data: { title: 'auth.recovery.reset.title' },
      },
      {
        path: 'logout',
        loadComponent: () =>
          import('./pages/logout/logout.component').then((module) => module.LogoutComponent),
        data: { title: 'auth.logout' },
      },
    ],
  },
];
