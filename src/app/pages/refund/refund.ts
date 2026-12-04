import { CurrencyPipe, DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { TranslatePipe } from '../../core/translate.pipe';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import { distinctUntilChanged, forkJoin, skip } from 'rxjs';
import { HlmButton } from '@spartan-ng/helm/button';
import { AuthService } from '../../core/auth.service';
import { Order, PaymentType, Refund as RefundRecord, ShiftReport } from '../../core/models';
import { OrderService } from '../../core/order.service';
import { toDate } from '../../core/loyalty';
import { RefundService } from '../../core/refund.service';
import { ShiftReportService } from '../../core/shift-report.service';
import { apiErrorMessage } from '../../core/api-error-message';
import { apiValidationErrors } from '../../core/api-validation';

@Component({
  selector: 'app-refund',
  imports: [CurrencyPipe, DatePipe, HlmButton, TranslatePipe],
  templateUrl: './refund.html',
  styleUrl: './refund.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Refund {
  private readonly api = inject(OrderService);
  private readonly refundsApi = inject(RefundService);
  private readonly shiftsApi = inject(ShiftReportService);
  private readonly auth = inject(AuthService);
  private readonly route = inject(ActivatedRoute);

  readonly orders = signal<Order[]>([]);
  readonly refunds = signal<RefundRecord[]>([]);
  readonly loading = signal(true);
  readonly error = signal('');
  readonly query = signal('');
  readonly selectedOrder = signal<Order | null>(null);
  readonly selectedRefund = computed(() => {
    const orderId = this.selectedOrder()?.id;
    return orderId == null
      ? null
      : (this.refunds().find((refund) => (refund.orderId ?? refund.order?.id) === orderId) ?? null);
  });
  readonly refundedOrderIds = signal<Set<number>>(new Set());
  readonly returnReason = signal('');
  readonly refundAmount = signal<number | null>(null);
  readonly fieldErrors = signal<{ amount?: string; reason?: string }>({});
  readonly confirming = signal(false);
  readonly saving = signal(false);
  readonly successMessage = signal('');
  readonly shiftReport = signal<ShiftReport | null>(null);
  readonly shiftLoading = signal(true);
  readonly shiftError = signal('');
  readonly date = toDate;
  readonly requiresActiveShift = computed(() => this.auth.role() === 'BRANCH_CASHIER');
  readonly shiftActive = computed(
    () => this.shiftReport() != null && this.shiftReport()?.shiftEnd == null,
  );
  readonly refundAmountValid = computed(() => {
    const order = this.selectedOrder();
    const amount = this.refundAmount();
    return (
      order != null &&
      amount != null &&
      Number.isFinite(amount) &&
      amount > 0 &&
      amount <= order.totalAmount
    );
  });
  readonly canProcessRefund = computed(
    () => !this.requiresActiveShift() || (!this.shiftLoading() && this.shiftActive()),
  );

  readonly filteredOrders = computed(() => {
    const query = this.query().trim().toLocaleLowerCase();
    const orderQuery = query.replace(/^#/, '');

    return [...this.orders()]
      .filter((order) => {
        const customer = order.customer?.fullName ?? '';
        const matchesSearch =
          !query ||
          String(order.id).includes(orderQuery) ||
          customer.toLocaleLowerCase().includes(query);
        return matchesSearch && this.isOwnBranchOrder(order);
      })
      .sort((a, b) => this.timestamp(b.createdAt) - this.timestamp(a.createdAt));
  });

  constructor() {
    this.load();
    toObservable(computed(() => this.auth.scopeKey()))
      .pipe(distinctUntilChanged(), skip(1), takeUntilDestroyed())
      .subscribe(() => {
        this.orders.set([]);
        this.refunds.set([]);
        this.refundedOrderIds.set(new Set());
        this.selectedOrder.set(null);
        this.returnReason.set('');
        this.refundAmount.set(null);
        this.confirming.set(false);
        this.saving.set(false);
        this.successMessage.set('');
        this.query.set('');
        this.error.set('');
        this.shiftReport.set(null);
        this.shiftError.set('');
        if (this.auth.isLoggedIn() && this.auth.canRefund()) this.load();
        else {
          this.loading.set(false);
          this.shiftLoading.set(false);
        }
      });
  }

  load(preserveSelection = false) {
    this.loading.set(true);
    if (!preserveSelection) {
      this.error.set('');
      this.selectedOrder.set(null);
    }
    if (this.requiresActiveShift()) this.loadShift();
    else this.shiftLoading.set(false);

    const user = this.auth.user();
    const scope = this.auth.scopeKey();
    if (!this.auth.canRefund()) {
      this.error.set('Refunds are only available to cashiers assigned to a branch.');
      this.loading.set(false);
      return;
    }
    if (user?.branchId == null) {
      this.error.set('Unable to identify your branch. Check your account and sign in again.');
      this.loading.set(false);
      return;
    }

    forkJoin({
      orders: this.api.getByBranch(user.branchId),
      refunds: this.refundsApi.getByBranch(user.branchId),
    }).subscribe({
      next: ({ orders, refunds }) => {
        if (scope !== this.auth.scopeKey()) return;
        const ownOrders = orders.filter(
          (order) => this.isOwnBranchOrder(order) && this.isOwnCashierOrder(order),
        );
        const ownOrderIds = new Set(ownOrders.map((order) => order.id));
        const ownRefunds = refunds.filter((refund) => {
          const orderId = refund.orderId ?? refund.order?.id;
          const branchId = refund.branch?.id ?? refund.branchId;
          const cashierId = refund.cashier?.id ?? refund.cashierId;
          return (
            orderId != null &&
            ownOrderIds.has(orderId) &&
            (branchId == null || branchId === user.branchId) &&
            (cashierId == null || cashierId === user.id)
          );
        });
        const mergedRefunds = new Map<number, RefundRecord>();
        for (const refund of this.refunds()) {
          const orderId = refund.orderId ?? refund.order?.id;
          if (orderId != null && ownOrderIds.has(orderId)) mergedRefunds.set(orderId, refund);
        }
        for (const refund of ownRefunds) {
          const orderId = refund.orderId ?? refund.order?.id;
          if (orderId != null) mergedRefunds.set(orderId, refund);
        }
        const currentRefunds = [...mergedRefunds.values()];
        this.orders.set(ownOrders);
        this.refunds.set(currentRefunds);
        this.refundedOrderIds.set(
          new Set(
            currentRefunds
              .map((refund) => refund.orderId ?? refund.order?.id)
              .filter((orderId): orderId is number => orderId != null),
          ),
        );
        if (!preserveSelection) this.openRequestedOrder(ownOrders);
        this.loading.set(false);
      },
      error: (error: unknown) => {
        if (scope !== this.auth.scopeKey()) return;
        this.orders.set([]);
        this.refunds.set([]);
        this.refundedOrderIds.set(new Set());
        this.error.set(
          apiErrorMessage(
            error,
            'Unable to load orders and refunds for this branch. Check the backend and try again.',
          ),
        );
        this.loading.set(false);
      },
    });
  }

  private loadShift() {
    const scope = this.auth.scopeKey();
    this.shiftReport.set(null);
    this.shiftError.set('');
    this.shiftLoading.set(true);
    this.shiftsApi.getCurrent().subscribe({
      next: (report) => {
        if (scope !== this.auth.scopeKey()) return;
        this.shiftReport.set(report);
        this.shiftLoading.set(false);
      },
      error: (error: unknown) => {
        if (scope !== this.auth.scopeKey()) return;
        this.shiftReport.set(null);
        this.shiftError.set(
          error instanceof HttpErrorResponse && error.status === 404
            ? ''
            : apiErrorMessage(error, 'Shift status could not be confirmed. Refresh and try again.'),
        );
        this.shiftLoading.set(false);
      },
    });
  }

  openOrder(order: Order) {
    if (!this.isOwnBranchOrder(order) || !this.isOwnCashierOrder(order)) return;
    this.selectedOrder.set(order);
    this.refundAmount.set(order.totalAmount);
    this.returnReason.set('');
    this.fieldErrors.set({});
    this.confirming.set(false);
    this.successMessage.set('');
  }

  private openRequestedOrder(orders: Order[]) {
    const requestedOrderId = Number(this.route.snapshot.queryParamMap.get('orderId'));
    if (!Number.isSafeInteger(requestedOrderId) || requestedOrderId <= 0) return;
    this.query.set(String(requestedOrderId));
    const order = orders.find((candidate) => candidate.id === requestedOrderId);
    if (order) this.openOrder(order);
  }

  backToSearch() {
    this.selectedOrder.set(null);
    this.confirming.set(false);
  }

  setRefundAmount(event: Event) {
    const value = (event.target as HTMLInputElement).value;
    this.refundAmount.set(value === '' ? null : Number(value));
    this.fieldErrors.update(({ reason }) => ({ reason }));
  }

  setReturnReason(value: string) {
    this.returnReason.set(value);
    this.fieldErrors.update(({ amount }) => ({ amount }));
  }

  showConfirmation() {
    if (!this.refundAmountValid() || !this.returnReason().trim() || !this.canProcessRefund())
      return;
    this.confirming.set(true);
  }

  cancelConfirmation() {
    this.confirming.set(false);
  }

  confirmRefund() {
    const order = this.selectedOrder();
    const amount = this.refundAmount();
    if (
      !order ||
      amount == null ||
      !this.refundAmountValid() ||
      !this.returnReason().trim() ||
      !this.canProcessRefund()
    ) {
      return;
    }
    if (this.refundedOrderIds().has(order.id) || this.saving()) return;

    this.error.set('');
    this.fieldErrors.set({});
    this.saving.set(true);
    const scope = this.auth.scopeKey();
    this.refundsApi
      .create({
        orderId: order.id,
        amount,
        reason: this.returnReason().trim(),
      })
      .subscribe({
        next: (createdRefund) => {
          if (scope !== this.auth.scopeKey()) return;
          this.saving.set(false);
          const savedRefund: RefundRecord = {
            ...createdRefund,
            orderId: createdRefund.orderId ?? createdRefund.order?.id ?? order.id,
            branchId: createdRefund.branchId ?? this.auth.user()?.branchId,
            cashierId: createdRefund.cashierId ?? this.auth.user()?.id,
          };
          this.refunds.update((refunds) => [
            ...refunds.filter((refund) => (refund.orderId ?? refund.order?.id) !== order.id),
            savedRefund,
          ]);
          this.refundedOrderIds.update((ids) => new Set(ids).add(order.id));
          this.successMessage.set(`Refund recorded for order #${order.id}.`);
          this.selectedOrder.set(null);
          this.confirming.set(false);
          this.load(true);
        },
        error: (error: unknown) => {
          if (scope !== this.auth.scopeKey()) return;
          this.saving.set(false);
          const errors = apiValidationErrors(error);
          const amountError = errors?.['amount'] ?? errors?.['refundAmount'];
          const reasonError = errors?.['reason'];
          this.fieldErrors.set({
            ...(amountError ? { amount: amountError } : {}),
            ...(reasonError ? { reason: reasonError } : {}),
          });
          const mappedFields = new Set(['amount', 'refundAmount', 'reason']);
          const fullyMapped =
            !!errors &&
            Object.keys(errors).length > 0 &&
            Object.keys(errors).every((field) => mappedFields.has(field));
          this.error.set(fullyMapped ? '' : this.refundErrorMessage(error));
          this.confirming.set(false);
          if (error instanceof HttpErrorResponse && error.status === 409) {
            this.load(true);
          } else if (error instanceof HttpErrorResponse && [403, 404].includes(error.status)) {
            this.orders.set([]);
            this.refunds.set([]);
            this.refundedOrderIds.set(new Set());
            this.selectedOrder.set(null);
          }
        },
      });
  }

  customerName(order: Order) {
    return (
      order.customer?.fullName ||
      (order.customerId ? `Customer #${order.customerId}` : 'Walk-in customer')
    );
  }

  unitPrice(item: Order['items'][number]) {
    return item.quantity > 0 ? item.price / item.quantity : (item.product?.sellingPrice ?? 0);
  }

  paymentLabel(paymentType: PaymentType | null | undefined) {
    switch (paymentType) {
      case 'CASH':
        return 'Cash';
      case 'CARD':
        return 'Card';
      case 'UPI':
        return 'UPI';
      default:
        return '—';
    }
  }

  private timestamp(value: Order['createdAt']) {
    return toDate(value)?.getTime() ?? 0;
  }

  private isOwnBranchOrder(order: Order) {
    const branchId = this.auth.user()?.branchId;
    return (order.branch?.id ?? order.branchId) === branchId;
  }

  private isOwnCashierOrder(order: Order) {
    const cashierId = this.auth.user()?.id;
    return (order.cashier?.id ?? order.cashierId) === cashierId;
  }

  private refundErrorMessage(error: unknown) {
    if (error instanceof HttpErrorResponse) {
      if (error.status === 400) {
        const message = this.responseMessage(error);
        return message
          ? `Refund rejected: ${message}`
          : 'Refund rejected: the amount must be greater than zero and cannot exceed the order total.';
      }
      if (error.status === 409) {
        const message = this.responseMessage(error);
        return message
          ? `Refund rejected: ${message}`
          : 'Refund rejected: this order may already have a refund or the shift is no longer active.';
      }
      if (error.status === 403) {
        return 'Refund rejected: you are not allowed to refund this order.';
      }
    }
    return apiErrorMessage(error, 'The refund could not be recorded. Please try again.');
  }

  private responseMessage(error: HttpErrorResponse) {
    if (typeof error.error === 'string') return error.error;
    if (error.error && typeof error.error.detail === 'string') return error.error.detail;
    if (error.error && typeof error.error.message === 'string') return error.error.message;
    const errors = apiValidationErrors(error);
    if (errors) return Object.values(errors).join(', ');
    return '';
  }
}
