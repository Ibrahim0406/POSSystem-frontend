import { HttpErrorResponse } from '@angular/common/http';
import { computed, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { AuthService } from '../../core/auth.service';
import { BranchService } from '../../core/branch.service';
import { Customer, Order } from '../../core/models';
import { CustomerService } from '../../core/customer.service';
import { OrderService } from '../../core/order.service';
import { ProductService } from '../../core/product.service';
import { ShiftReportService } from '../../core/shift-report.service';
import { StoreOperationsService } from '../../core/store-operations.service';
import { CashierDashboard } from './cashier-dashboard';

describe('CashierDashboard', () => {
  type User = { id: number; branchId: number; storeId: number } | null;
  let updateUser: (user: User) => void;
  let createOrder: ReturnType<typeof vi.fn>;
  let getCustomers: ReturnType<typeof vi.fn>;
  let getByBranch: ReturnType<typeof vi.fn>;
  let getByStore: ReturnType<typeof vi.fn>;
  let getInventory: ReturnType<typeof vi.fn>;
  let getCurrentShift: ReturnType<typeof vi.fn>;
  let startShift: ReturnType<typeof vi.fn>;

  beforeEach(async () => {
    createOrder = vi.fn(() => of({ id: 42 } as Order));
    getCustomers = vi.fn(() => of([{ id: 29, fullName: 'Alex Morgan' } as Customer]));
    getByBranch = vi.fn(() => of([]));
    getByStore = vi.fn(() => of([]));
    getInventory = vi.fn(() => of([]));
    getCurrentShift = vi.fn(() =>
      of({ id: 21, shiftStart: '2026-11-25T13:00:00Z', shiftEnd: null }),
    );
    startShift = vi.fn(() => of({ id: 21, shiftStart: '2026-11-25T13:00:00Z', shiftEnd: null }));
    const user = signal<User>({ id: 5, branchId: 7, storeId: 2 });
    updateUser = (nextUser) => user.set(nextUser);
    const role = computed(() => (user() ? 'BRANCH_CASHIER' : null));

    await TestBed.configureTestingModule({
      imports: [CashierDashboard],
      providers: [
        {
          provide: AuthService,
          useValue: {
            user: () => user(),
            role,
            isLoggedIn: computed(() => user() !== null),
            scopeKey: computed(() => {
              const current = user();
              return current
                ? `${current.id}:BRANCH_CASHIER:${current.storeId}:${current.branchId}:ACTIVE`
                : 'anonymous';
            }),
            canRefund: computed(() => role() === 'BRANCH_CASHIER'),
            canCreateCustomers: computed(() => role() === 'BRANCH_CASHIER'),
            canAccessCustomers: computed(() => role() === 'BRANCH_CASHIER'),
          },
        },
        { provide: CustomerService, useValue: { getAll: getCustomers } },
        { provide: BranchService, useValue: { getById: () => of({ id: 7, storeId: 2 }) } },
        { provide: ProductService, useValue: { getByStore } },
        { provide: StoreOperationsService, useValue: { getInventory } },
        {
          provide: ShiftReportService,
          useValue: { getCurrent: getCurrentShift, start: startShift },
        },
        { provide: OrderService, useValue: { createOrder, getByBranch } },
      ],
    }).compileComponents();
  });

  it('only offers products that have inventory in the assigned branch', () => {
    getByStore.mockReturnValue(
      of([
        { id: 1, name: 'Coffee', sku: 'CF-1', sellingPrice: 8, storeId: 2 },
        { id: 2, name: 'Tea', sku: 'TE-1', sellingPrice: 4, storeId: 2 },
      ]),
    );
    getInventory.mockReturnValue(of([{ id: 3, branchId: 7, productId: 1, quantity: 6 }]));

    const component = TestBed.createComponent(CashierDashboard).componentInstance;

    expect(component.products().map((product) => [product.id, product.availableQuantity])).toEqual([
      [1, 6],
    ]);
  });

  it('lets an assigned cashier open customer creation from POS', () => {
    const fixture = TestBed.createComponent(CashierDashboard);
    fixture.detectChanges();
    const component = fixture.componentInstance;

    expect(fixture.nativeElement.textContent).toContain('Add customer');
    component.openCustomerForm();
    expect(component.showCustomerForm()).toBe(true);
  });

  it('loads customers and submits the selected customer with an order', () => {
    const component = TestBed.createComponent(CashierDashboard).componentInstance;
    component.addProduct({
      id: 1,
      name: 'Coffee',
      sku: 'CF-1',
      sellingPrice: 8,
      availableQuantity: 3,
    });
    component.selectedCustomerId.set(29);

    component.proceedPayment();

    expect(getCustomers).toHaveBeenCalled();
    expect(component.customers()).toEqual([{ id: 29, fullName: 'Alex Morgan' }]);
    expect(createOrder).toHaveBeenCalledWith({
      customer: { id: 29 },
      paymentType: 'CASH',
      items: [{ productId: 1, quantity: 1, price: 8 }],
    });
  });

  it('limits cart quantity to branch stock and calculates read-only totals', () => {
    const component = TestBed.createComponent(CashierDashboard).componentInstance;
    const product = {
      id: 1,
      name: 'Coffee',
      sku: 'CF-1',
      sellingPrice: 8,
      availableQuantity: 2,
    };

    component.addProduct(product);
    component.addProduct(product);
    component.addProduct(product);

    expect(component.itemCount()).toBe(2);
    expect(component.subtotal()).toBe(16);
    expect(component.total()).toBe(16);
  });

  it('does not create an order with a product missing from branch stock', () => {
    const component = TestBed.createComponent(CashierDashboard).componentInstance;
    component.addProduct({
      id: 1,
      name: 'Coffee',
      sku: 'CF-1',
      sellingPrice: 8,
      availableQuantity: 0,
    });
    component.proceedPayment();

    expect(createOrder).not.toHaveBeenCalled();
  });

  it('rejects empty or non-positive order lines before sending', () => {
    const component = TestBed.createComponent(CashierDashboard).componentInstance;

    component.proceedPayment();
    expect(createOrder).not.toHaveBeenCalled();

    component.cart.set([
      {
        product: {
          id: 1,
          name: 'Coffee',
          sku: 'CF-1',
          sellingPrice: 0,
          availableQuantity: 2,
        },
        quantity: 1,
      },
    ]);
    component.proceedPayment();

    expect(createOrder).not.toHaveBeenCalled();
    expect(component.error()).toContain('positive quantity and amount');
  });

  it('blocks sales without an active shift and offers to start one', () => {
    getCurrentShift.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 404 })));
    const fixture = TestBed.createComponent(CashierDashboard);
    fixture.detectChanges();
    const component = fixture.componentInstance;

    component.addProduct({
      id: 1,
      name: 'Coffee',
      sku: 'CF-1',
      sellingPrice: 8,
      availableQuantity: 3,
    });
    component.proceedPayment();

    expect(component.shiftActive()).toBe(false);
    expect(component.cart()).toEqual([]);
    expect(createOrder).not.toHaveBeenCalled();
    expect(fixture.nativeElement.textContent).toContain('Start shift');
  });

  it('starts a shift and reloads the cashier shift state', () => {
    getCurrentShift
      .mockReturnValueOnce(throwError(() => new HttpErrorResponse({ status: 404 })))
      .mockReturnValueOnce(of({ id: 21, shiftStart: '2026-11-25T13:00:00Z', shiftEnd: null }));
    const component = TestBed.createComponent(CashierDashboard).componentInstance;

    component.startShift();

    expect(startShift).toHaveBeenCalledOnce();
    expect(getCurrentShift).toHaveBeenCalledTimes(2);
    expect(component.shiftActive()).toBe(true);
  });

  it('blocks sales when the server reports a completed shift', () => {
    getCurrentShift.mockReturnValue(
      of({ id: 21, shiftStart: '2026-11-25T13:00:00Z', shiftEnd: '2026-11-25T18:00:00Z' }),
    );
    const component = TestBed.createComponent(CashierDashboard).componentInstance;
    component.cart.set([
      {
        product: {
          id: 1,
          name: 'Coffee',
          sku: 'CF-1',
          sellingPrice: 8,
          availableQuantity: 3,
        },
        quantity: 1,
      },
    ]);

    component.proceedPayment();

    expect(component.shiftActive()).toBe(false);
    expect(createOrder).not.toHaveBeenCalled();
  });

  it('refreshes shift status and blocks further sales after a shift conflict', () => {
    getCurrentShift
      .mockReturnValueOnce(of({ id: 21, shiftStart: '2026-11-25T13:00:00Z', shiftEnd: null }))
      .mockReturnValueOnce(
        of({ id: 21, shiftStart: '2026-11-25T13:00:00Z', shiftEnd: '2026-11-25T18:00:00Z' }),
      );
    createOrder.mockReturnValue(
      throwError(
        () =>
          new HttpErrorResponse({
            status: 409,
            error: { message: 'Shift is not active.' },
          }),
      ),
    );
    const component = TestBed.createComponent(CashierDashboard).componentInstance;
    component.addProduct({
      id: 1,
      name: 'Coffee',
      sku: 'CF-1',
      sellingPrice: 8,
      availableQuantity: 3,
    });

    component.proceedPayment();

    expect(component.error()).toContain('inactive or has ended');
    expect(getCurrentShift).toHaveBeenCalledTimes(2);
    expect(component.shiftActive()).toBe(false);
    component.cart.set([
      {
        product: {
          id: 1,
          name: 'Coffee',
          sku: 'CF-1',
          sellingPrice: 8,
          availableQuantity: 3,
        },
        quantity: 1,
      },
    ]);
    component.proceedPayment();
    expect(createOrder).toHaveBeenCalledOnce();
  });

  it('shows insufficient stock errors and refreshes branch inventory', () => {
    createOrder.mockReturnValue(
      throwError(
        () =>
          new HttpErrorResponse({
            status: 400,
            error: { message: 'Insufficient stock for Coffee.' },
          }),
      ),
    );
    const component = TestBed.createComponent(CashierDashboard).componentInstance;
    component.addProduct({
      id: 1,
      name: 'Coffee',
      sku: 'CF-1',
      sellingPrice: 8,
      availableQuantity: 3,
    });

    component.proceedPayment();

    expect(component.error()).toContain('not enough stock');
    expect(getInventory).toHaveBeenCalledTimes(2);
  });

  it('refreshes branch inventory and own order history after order creation', () => {
    const component = TestBed.createComponent(CashierDashboard).componentInstance;
    component.addProduct({
      id: 1,
      name: 'Coffee',
      sku: 'CF-1',
      sellingPrice: 8,
      availableQuantity: 3,
    });

    component.proceedPayment();

    expect(createOrder).toHaveBeenCalledWith({
      customer: null,
      paymentType: 'CASH',
      items: [{ productId: 1, quantity: 1, price: 8 }],
    });
    expect(getInventory).toHaveBeenCalledTimes(2);
    expect(getByBranch).toHaveBeenCalledTimes(2);
  });

  it('clears cashier state when the authenticated scope logs out', async () => {
    const fixture = TestBed.createComponent(CashierDashboard);
    fixture.detectChanges();
    await fixture.whenStable();
    const component = fixture.componentInstance;
    component.products.set([
      { id: 1, name: 'Coffee', sku: 'CF-1', sellingPrice: 8, availableQuantity: 4 },
    ]);
    component.cart.set([
      {
        product: {
          id: 1,
          name: 'Coffee',
          sku: 'CF-1',
          sellingPrice: 8,
          availableQuantity: 4,
        },
        quantity: 1,
      },
    ]);
    component.search.set('coffee');
    component.success.set('Order created');

    updateUser(null);
    await fixture.whenStable();

    expect(component.products()).toEqual([]);
    expect(component.cart()).toEqual([]);
    expect(component.recentOrders()).toEqual([]);
    expect(component.search()).toBe('');
    expect(component.success()).toBe('');
    expect(component.shiftActive()).toBe(false);
  });
});
