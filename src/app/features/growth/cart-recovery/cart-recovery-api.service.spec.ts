import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { apiUrl } from '../../../../testing/api-url';
import { CartRecoveryApiService } from './cart-recovery-api.service';

describe('Tenant cart recovery API boundary', () => {
  it('requests a bounded server page and posts only the operator reason without tenant or customer scope', () => {
    TestBed.configureTestingModule({providers:[provideHttpClient(),provideHttpClientTesting()]});
    const api=TestBed.inject(CartRecoveryApiService),http=TestBed.inject(HttpTestingController);
    api.list(2).subscribe();
    const listing=http.expectOne(request => request.url===apiUrl('/cart-recovery') && request.params.get('page')==='2' && request.params.get('per_page')==='20');
    expect(listing.request.params.keys().sort()).toEqual(['page','per_page']);
    listing.flush({success:true,statusCode:200,data:{items:[],current_page:2,last_page:2,total:0,enabled:false,test_adapter_only:true}});
    api.retry(17,'Checked consent and current eligibility.').subscribe();
    const retry=http.expectOne(apiUrl('/cart-recovery/17/retry'));
    expect(retry.request.method).toBe('POST');expect(retry.request.body).toEqual({reason:'Checked consent and current eligibility.'});
    retry.flush({success:true,statusCode:200,data:{queued_for_recheck:true}});http.verify();
  });
});
