import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideRouter } from '@angular/router';
import { computed, signal } from '@angular/core';
import { of } from 'rxjs';
import { AuthService } from '../../core/auth.service';
import { CustomerService } from '../../core/customer.service';
import { CustomerForm } from '../../shared/customer-form';
import { CustomerDetail } from './customer-detail';

describe('CustomerDetail', () => {
  it('lets a Branch Cashier edit customer contact details but not delete the customer', async () => {
    const customer = {
      id: 4,
      fullName: 'Alex Morgan',
      email: 'alex@example.com',
      phone: '061123456',
    };
    const updatedCustomer = {
      ...customer,
      fullName: 'Alex Smith',
      email: 'alex.smith@example.com',
      phone: '062987654',
    };
    const api = {
      getById: vi.fn(() => of(customer)),
      getOrders: vi.fn(() => of([])),
      update: vi.fn(() => of(updatedCustomer)),
      delete: vi.fn(),
    };

    TestBed.configureTestingModule({
      imports: [CustomerDetail],
      providers: [
        provideRouter([]),
        {
          provide: AuthService,
          useValue: {
            isLoggedIn: () => true,
            canAccessCustomers: computed(() => true),
            role: computed(() => 'BRANCH_CASHIER'),
            scopeKey: signal('5:ROLE_BRANCH_CASHIER:2:7:ACTIVE'),
          },
        },
        { provide: CustomerService, useValue: api },
      ],
    });

    const fixture = TestBed.createComponent(CustomerDetail);
    fixture.componentRef.setInput('id', 4);
    fixture.detectChanges();
    await fixture.whenStable();
    const detail = fixture.componentInstance;

    expect(detail.canEditCustomer()).toBe(true);
    expect(detail.canDeleteCustomer()).toBe(false);
    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector('.profile .btns button')).not.toBeNull();
    expect(root.textContent).not.toContain('Delete');

    root.querySelector<HTMLButtonElement>('.profile .btns button')?.click();
    fixture.detectChanges();
    const form = fixture.debugElement.query(By.directive(CustomerForm)).componentInstance as CustomerForm;
    form.form.setValue({
      fullName: updatedCustomer.fullName,
      email: updatedCustomer.email,
      phone: updatedCustomer.phone,
    });
    form.submit();
    fixture.detectChanges();

    expect(api.update).toHaveBeenCalledWith(4, {
      fullName: updatedCustomer.fullName,
      email: updatedCustomer.email,
      phone: updatedCustomer.phone,
    });
    expect(detail.customer()).toEqual(updatedCustomer);
    expect(detail.editing()).toBe(false);

    detail.remove();
    expect(api.delete).not.toHaveBeenCalled();
  });
});
