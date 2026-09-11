import { CanMatchFn } from '@angular/router';

import { environment } from '../../../environments/environment';

/**
 * Gates dev-only surfaces (the kitchen-sink style guide) behind the
 * development configuration; the production environment file replaces this
 * module with `devTools: false`, which makes these routes fall through to the
 * wildcard 404.
 */
export const devToolsGuard: CanMatchFn = () => environment.devTools === true;
