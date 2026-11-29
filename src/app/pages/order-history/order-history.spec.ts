import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { of, throwError } from 'rxjs';
import { AuthService } from '../../core/auth.service';
import { Order } from '../../core/models';
import { OrderService } from '../../core/order.service';
import { RefundService } from '../../core/refund.service';
import { ShiftReportService } from '../../core/shift-report.service';
import { OrderHistory } from './order-history';

const activeShiftApi = {
  getCurrent: () =>
    of({ id: 21, shiftStart: '2026-11-25T13:00:00Z', shiftEnd: null }),
};

describe('OrderHistory', () => {
  it('navigates to refunds with the selected order when initiating a return', async () => {
    const ownOrder: Order = {
      id: 11,
      branchId: 7,
      cashierId: 5,
      createdAt: '2026-11-25T10:00:00Z',
      totalAmount: 20,
      items: [],
    };
    const navigate = vi.fn();

    TestBed.configureTestingModule({
      imports: [OrderHistory],
      providers: [
        {
          provide: AuthService,
          useValue: {
            user: () => ({ id: 5, branchId: 7 }),
            role: () => 'BRANCH_CASHIER',
            scopeKey: () => '5:ROLE_BRANCH_CASHIER:7',
            canViewBranchOrders: () => true,
            canRefund: () => true,
          },
        },
        { provide: OrderService, useValue: { getByBranch: () => of([ownOrder]) } },
        { provide: RefundService, useValue: { getByBranch: () => of([]) } },
        { provide: ShiftReportService, useValue: activeShiftApi },
        { provide: Router, useValue: { navigate } },
      ],
    });

    const fixture = TestBed.createComponent(OrderHistory);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.componentInstance.openDetails(ownOrder);
    fixture.componentInstance.initiateReturn();

    expect(navigate).toHaveBeenCalledWith(['/refund'], { queryParams: { orderId: 11 } });
  });

  it('shows only this cashier’s orders from their assigned branch', async () => {
    const ownOrder: Order = {
      id: 11,
      branchId: 7,
      cashierId: 5,
      createdAt: '2026-11-25T10:00:00Z',
      totalAmount: 20,
      items: [],
    };
    const otherCashierOrder: Order = {
      ...ownOrder,
      id: 12,
      cashierId: 6,
    };
    const otherBranchOrder: Order = {
      ...ownOrder,
      id: 13,
      branchId: 8,
    };

    TestBed.configureTestingModule({
      imports: [OrderHistory],
      providers: [
        {
          provide: AuthService,
          useValue: {
            user: () => ({ id: 5, branchId: 7 }),
            role: () => 'BRANCH_CASHIER',
            scopeKey: () => '5:ROLE_BRANCH_CASHIER:7',
            canViewBranchOrders: () => true,
            canRefund: () => true,
          },
        },
        {
          provide: OrderService,
          useValue: {
            getByBranch: () => of([ownOrder, otherCashierOrder, otherBranchOrder]),
          },
        },
        { provide: RefundService, useValue: { getByBranch: () => of([]) } },
        { provide: ShiftReportService, useValue: activeShiftApi },
      ],
    });

    const fixture = TestBed.createComponent(OrderHistory);
    fixture.detectChanges();
    await fixture.whenStable();

    expect(fixture.componentInstance.orders()).toEqual([ownOrder]);
  });

  it('shows refunded orders and disables the return action', async () => {
    const refundedOrder: Order = {
      id: 11,
      branchId: 7,
      cashierId: 5,
      createdAt: '2026-11-25T10:00:00Z',
      totalAmount: 20,
      items: [],
    };

    TestBed.configureTestingModule({
      imports: [OrderHistory],
      providers: [
        {
          provide: AuthService,
          useValue: {
            user: () => ({ id: 5, branchId: 7 }),
            role: () => 'BRANCH_CASHIER',
            scopeKey: () => '5:ROLE_BRANCH_CASHIER:7',
            canViewBranchOrders: () => true,
            canRefund: () => true,
          },
        },
        { provide: OrderService, useValue: { getByBranch: () => of([refundedOrder]) } },
        {
          provide: RefundService,
          useValue: { getByBranch: () => of([{ id: 3, orderId: 11, amount: 20 }]) },
        },
        { provide: ShiftReportService, useValue: activeShiftApi },
        { provide: Router, useValue: { navigate: vi.fn() } },
      ],
    });

    const fixture = TestBed.createComponent(OrderHistory);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.componentInstance.openDetails(refundedOrder);
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('Refunded');
    const rootElement = fixture.nativeElement as HTMLElement;
    const returnButton = Array.from(rootElement.querySelectorAll<HTMLButtonElement>('button')).find(
      (button) => button.textContent?.includes('Already refunded'),
    );
    expect(returnButton?.disabled).toBe(true);
  });

  it('disables cashier returns when the current shift is missing', async () => {
    const ownOrder: Order = {
      id: 11,
      branchId: 7,
      cashierId: 5,
      createdAt: '2026-11-25T10:00:00Z',
      totalAmount: 20,
      items: [],
    };

    TestBed.configureTestingModule({
      imports: [OrderHistory],
      providers: [
        {
          provide: AuthService,
          useValue: {
            user: () => ({ id: 5, branchId: 7 }),
            role: () => 'BRANCH_CASHIER',
            scopeKey: () => '5:ROLE_BRANCH_CASHIER:7',
            canViewBranchOrders: () => true,
            canRefund: () => true,
          },
        },
        { provide: OrderService, useValue: { getByBranch: () => of([ownOrder]) } },
        { provide: RefundService, useValue: { getByBranch: () => of([]) } },
        {
          provide: ShiftReportService,
          useValue: {
            getCurrent: () => throwError(() => new HttpErrorResponse({ status: 404 })),
          },
        },
      ],
    });

    const fixture = TestBed.createComponent(OrderHistory);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.componentInstance.openDetails(ownOrder);
    fixture.detectChanges();

    const rootElement = fixture.nativeElement as HTMLElement;
    const returnButton = Array.from(
      rootElement.querySelectorAll<HTMLButtonElement>('button'),
    ).find((button) => button.textContent?.includes('Initiate return'));
    expect(returnButton?.disabled).toBe(true);
    expect(rootElement.textContent).toContain('No active shift');
  });
});
