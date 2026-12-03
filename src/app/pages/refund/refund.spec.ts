import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import { Observable, of, throwError } from 'rxjs';
import { AuthService } from '../../core/auth.service';
import { Order, Refund as RefundRecord, ShiftReport } from '../../core/models';
import { OrderService } from '../../core/order.service';
import { RefundService } from '../../core/refund.service';
import { ShiftReportService } from '../../core/shift-report.service';
import { Refund } from './refund';

const activeShift: ShiftReport = {
  id: 21,
  shiftStart: '2026-11-25T13:00:00Z',
  shiftEnd: null,
  totalSales: 0,
  totalRefunds: 0,
  netSales: 0,
  totalOrders: 0,
};
const activeShiftApi = { getCurrent: () => of(activeShift) };
const ownOrder: Order = {
  id: 11,
  branchId: 7,
  cashierId: 5,
  createdAt: '2026-11-25T10:00:00Z',
  totalAmount: 20,
  items: [{ id: 1, productId: 2, quantity: 1, price: 20 }],
};

function configureRefund(
  options: {
    orders?: Order[];
    refunds?: () => Observable<RefundRecord[]>;
    create?: ReturnType<typeof vi.fn>;
    currentShift?: { getCurrent: () => Observable<ShiftReport> };
    orderId?: string;
  } = {},
) {
  const create = options.create ?? vi.fn(() => of({ id: 3, orderId: 11, amount: 20 }));
  TestBed.configureTestingModule({
    imports: [Refund],
    providers: [
      {
        provide: ActivatedRoute,
        useValue: {
          snapshot: {
            queryParamMap: convertToParamMap(options.orderId ? { orderId: options.orderId } : {}),
          },
        },
      },
      {
        provide: AuthService,
        useValue: {
          user: () => ({ id: 5, branchId: 7 }),
          role: () => 'BRANCH_CASHIER',
          scopeKey: () => '5:ROLE_BRANCH_CASHIER:7',
          canRefund: () => true,
          isLoggedIn: () => true,
        },
      },
      { provide: OrderService, useValue: { getByBranch: () => of(options.orders ?? [ownOrder]) } },
      {
        provide: RefundService,
        useValue: {
          getByBranch: options.refunds ?? (() => of([])),
          create,
        },
      },
      {
        provide: ShiftReportService,
        useValue: options.currentShift ?? activeShiftApi,
      },
    ],
  });
  return { fixture: TestBed.createComponent(Refund), create };
}

describe('Refund', () => {
  it('lists only the cashier’s own branch orders and marks refunds per order', async () => {
    const otherCashierOrder: Order = { ...ownOrder, id: 12, cashierId: 6 };
    const { fixture } = configureRefund({
      orders: [ownOrder, otherCashierOrder],
      refunds: () =>
        of([
          { id: 1, orderId: 11, amount: 20 },
          { id: 2, branchId: 7, cashierId: 6, orderId: 12, amount: 20 },
        ]),
    });

    fixture.detectChanges();
    await fixture.whenStable();

    expect(fixture.componentInstance.orders()).toEqual([ownOrder]);
    expect(fixture.componentInstance.refundedOrderIds()).toEqual(new Set([11]));
    fixture.componentInstance.openOrder(ownOrder);
    fixture.detectChanges();
    expect(fixture.componentInstance.selectedRefund()?.amount).toBe(20);
    expect(fixture.nativeElement.textContent).toContain('The backend records refunds per order');
  });

  it('submits the whole-order amount with an active shift and refreshes the refund status', async () => {
    const { fixture, create } = configureRefund();
    fixture.detectChanges();
    await fixture.whenStable();
    const component = fixture.componentInstance;

    component.openOrder(ownOrder);
    component.returnReason.set('Damaged');
    component.confirmRefund();

    expect(create).toHaveBeenCalledWith({
      orderId: 11,
      amount: 20,
      reason: 'Damaged',
    });
    expect(component.refundedOrderIds().has(11)).toBe(true);
    expect(component.refunds().some((refund) => refund.orderId === 11)).toBe(true);
    expect(component.selectedOrder()).toBe(null);
    expect(component.successMessage()).toContain('Refund recorded for order #11');
  });

  it('shows a conflict and refreshes refund data when the backend returns 409', async () => {
    const create = vi.fn(() =>
      throwError(
        () =>
          new HttpErrorResponse({
            status: 409,
            error: { message: 'A refund already exists for this order.' },
          }),
      ),
    );
    let refundRequestCount = 0;
    const { fixture } = configureRefund({
      create,
      refunds: () => {
        refundRequestCount += 1;
        return of(refundRequestCount > 1 ? [{ id: 4, orderId: 11, amount: 20 }] : []);
      },
    });
    fixture.detectChanges();
    await fixture.whenStable();
    const component = fixture.componentInstance;
    component.openOrder(ownOrder);
    component.returnReason.set('Damaged');
    component.confirmRefund();

    expect(create).toHaveBeenCalledOnce();
    expect(component.error()).toContain('Refund rejected: A refund already exists');
    expect(component.refundedOrderIds().has(11)).toBe(true);
  });

  it('blocks refunds when the cashier has no active shift', async () => {
    const create = vi.fn();
    const { fixture } = configureRefund({
      create,
      currentShift: {
        getCurrent: () => throwError(() => new HttpErrorResponse({ status: 404 })),
      },
    });
    fixture.detectChanges();
    await fixture.whenStable();
    const component = fixture.componentInstance;
    const rootElement = fixture.nativeElement as HTMLElement;
    const selectButton = Array.from(rootElement.querySelectorAll<HTMLButtonElement>('button')).find(
      (button) => button.textContent?.includes('Select for Return'),
    );
    expect(selectButton?.disabled).toBe(true);
    component.openOrder(ownOrder);
    component.returnReason.set('Damaged');
    fixture.detectChanges();

    const processButton = Array.from(
      rootElement.querySelectorAll<HTMLButtonElement>('button'),
    ).find((button) => button.textContent?.includes('Process refund'));
    expect(component.canProcessRefund()).toBe(false);
    expect(processButton?.disabled).toBe(true);
    component.confirmRefund();
    expect(create).not.toHaveBeenCalled();
  });

  it('blocks refunds after the server reports a completed shift', async () => {
    const create = vi.fn();
    const { fixture } = configureRefund({
      create,
      currentShift: {
        getCurrent: () =>
          of({
            ...activeShift,
            shiftEnd: '2026-11-25T18:00:00Z',
          }),
      },
    });
    fixture.detectChanges();
    await fixture.whenStable();
    const component = fixture.componentInstance;
    component.openOrder(ownOrder);
    component.returnReason.set('Damaged');

    expect(component.shiftActive()).toBe(false);
    expect(component.canProcessRefund()).toBe(false);
    component.confirmRefund();
    expect(create).not.toHaveBeenCalled();
  });

  it('validates that the refund amount is positive and no greater than the order total', async () => {
    const { fixture, create } = configureRefund();
    fixture.detectChanges();
    await fixture.whenStable();
    const component = fixture.componentInstance;
    component.openOrder(ownOrder);
    component.refundAmount.set(20.01);
    component.returnReason.set('Damaged');
    fixture.detectChanges();

    expect(component.refundAmountValid()).toBe(false);
    expect(fixture.nativeElement.textContent).toContain('cannot exceed');
    component.confirmRefund();
    expect(create).not.toHaveBeenCalled();
  });

  it('displays a backend 400 refund validation error', async () => {
    const create = vi.fn(() =>
      throwError(
        () =>
          new HttpErrorResponse({
            status: 400,
            error: { message: 'Refund amount exceeds order total.' },
          }),
      ),
    );
    const { fixture } = configureRefund({ create });
    fixture.detectChanges();
    await fixture.whenStable();
    const component = fixture.componentInstance;
    component.openOrder(ownOrder);
    component.returnReason.set('Damaged');
    component.confirmRefund();

    expect(component.error()).toContain('Refund rejected: Refund amount exceeds order total.');
  });

  it('associates backend refund validation errors with the matching inputs', async () => {
    const create = vi.fn(() =>
      throwError(
        () =>
          new HttpErrorResponse({
            status: 400,
            error: {
              title: 'Bad Request',
              detail: 'Request validation failed',
              status: 400,
              errors: { amount: 'must be positive' },
            },
          }),
      ),
    );
    const { fixture } = configureRefund({ create });
    fixture.detectChanges();
    await fixture.whenStable();
    const component = fixture.componentInstance;
    component.openOrder(ownOrder);
    component.setReturnReason('Damaged');
    component.confirmRefund();

    expect(component.fieldErrors().amount).toBe('must be positive');
    expect(component.error()).toBe('');
  });

  it('opens the requested order from the order history handoff', async () => {
    const { fixture } = configureRefund({ orderId: '11' });
    fixture.detectChanges();
    await fixture.whenStable();

    expect(fixture.componentInstance.selectedOrder()).toEqual(ownOrder);
    expect(fixture.nativeElement.textContent).toContain('Return order #11');
    expect(fixture.nativeElement.textContent).toContain('Order total');
  });
});
