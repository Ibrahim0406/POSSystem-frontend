import { DOCUMENT, CurrencyPipe, DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  HostListener,
  computed,
  inject,
  signal,
} from '@angular/core';
import { Router } from '@angular/router';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { distinctUntilChanged, forkJoin, skip } from 'rxjs';
import { HlmButton } from '@spartan-ng/helm/button';
import { TranslatePipe } from '../../core/translate.pipe';
import { AuthService } from '../../core/auth.service';
import { Order, OrderItem, ShiftReport } from '../../core/models';
import { OrderService } from '../../core/order.service';
import { RefundService } from '../../core/refund.service';
import { ShiftReportService } from '../../core/shift-report.service';
import { toDate } from '../../core/loyalty';
import { apiErrorMessage } from '../../core/api-error-message';

type DateFilter = 'all' | 'today' | 'week' | 'month' | 'custom';

@Component({
  selector: 'app-order-history',
  imports: [CurrencyPipe, DatePipe, HlmButton, TranslatePipe],
  templateUrl: './order-history.html',
  styleUrl: './order-history.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class OrderHistory {
  private api = inject(OrderService);
  private refundsApi = inject(RefundService);
  private shiftsApi = inject(ShiftReportService);
  private auth = inject(AuthService);
  private document = inject(DOCUMENT);
  private router = inject(Router);

  readonly shiftReport = signal<ShiftReport | null>(null);
  readonly loadingShift = signal(true);
  readonly shiftError = signal('');
  readonly requiresActiveShift = computed(() => this.auth.role() === 'BRANCH_CASHIER');
  readonly shiftActive = computed(
    () => this.shiftReport() != null && this.shiftReport()?.shiftEnd == null,
  );
  readonly canAccessRefunds = this.auth.canRefund;
  readonly canInitiateReturn = computed(
    () =>
      this.auth.canRefund() &&
      (this.auth.role() !== 'BRANCH_CASHIER' ||
        (!this.loadingShift() && this.shiftActive())),
  );
  readonly orders = signal<Order[]>([]);
  readonly refundedOrderIds = signal<Set<number>>(new Set());
  readonly selectedOrder = signal<Order | null>(null);
  readonly loading = signal(true);
  readonly error = signal('');
  readonly query = signal('');
  readonly dateFilter = signal<DateFilter>('all');
  readonly customStart = signal('');
  readonly customEnd = signal('');
  readonly date = toDate;

  readonly filteredOrders = computed(() => {
    const query = this.query().trim().toLocaleLowerCase();
    const orderQuery = query.replace(/^#/, '');
    const range = this.dateRange();

    return [...this.orders()]
      .filter((order) => {
        const customer = order.customer?.fullName ?? '';
        const customerId = order.customerId ? `customer #${order.customerId}` : '';
        const matchesSearch =
          !query ||
          String(order.id).includes(orderQuery) ||
          customer.toLocaleLowerCase().includes(query) ||
          customerId.includes(query);
        const timestamp = this.timestamp(order.createdAt);
        const matchesDate =
          timestamp !== null &&
          (!range.start || timestamp >= range.start) &&
          (!range.end || timestamp < range.end);

        return matchesSearch && matchesDate;
      })
      .sort((a, b) => (this.timestamp(b.createdAt) ?? 0) - (this.timestamp(a.createdAt) ?? 0));
  });

  constructor() {
    this.load();
    toObservable(computed(() => this.auth.scopeKey()))
      .pipe(distinctUntilChanged(), skip(1), takeUntilDestroyed())
      .subscribe(() => {
        this.orders.set([]);
        this.refundedOrderIds.set(new Set());
        this.shiftReport.set(null);
        this.shiftError.set('');
        this.selectedOrder.set(null);
        this.query.set('');
        this.dateFilter.set('all');
        this.customStart.set('');
        this.customEnd.set('');
        this.error.set('');
        if (this.auth.isLoggedIn() && this.auth.canViewBranchOrders()) this.load();
        else this.loading.set(false);
      });
  }

  load() {
    this.loading.set(true);
    this.error.set('');
    this.orders.set([]);
    this.selectedOrder.set(null);
    const user = this.auth.user();
    const scope = this.auth.scopeKey();
    if (this.auth.role() === 'BRANCH_CASHIER') this.loadShift();
    else this.loadingShift.set(false);
    const cashierId = user?.id;
    const isCashier = this.auth.role() === 'BRANCH_CASHIER';
    if (!this.auth.canViewBranchOrders()) {
      this.error.set('Order history is only available to branch managers and cashiers.');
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
        const branchOrders = orders.filter(
          (order) =>
            (order.branch?.id ?? order.branchId) === user.branchId &&
            (!isCashier || (order.cashier?.id ?? order.cashierId) === cashierId),
        );
        const branchOrderIds = new Set(branchOrders.map((order) => order.id));
        this.orders.set(branchOrders);
        this.refundedOrderIds.set(
          new Set(
            refunds
              .filter(
                (refund) =>
                  (refund.branch?.id ?? refund.branchId ?? user.branchId) === user.branchId,
              )
              .map((refund) => refund.orderId ?? refund.order?.id)
              .filter(
                (orderId): orderId is number =>
                  orderId != null && branchOrderIds.has(orderId),
              ),
          ),
        );
        this.loading.set(false);
      },
      error: (error: unknown) => {
        if (scope !== this.auth.scopeKey()) return;
        this.orders.set([]);
        this.refundedOrderIds.set(new Set());
        this.selectedOrder.set(null);
        this.error.set(
          apiErrorMessage(
            error,
            'Unable to load orders for this branch. Check that the backend is available and try again.',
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
    this.loadingShift.set(true);
    this.shiftsApi.getCurrent().subscribe({
      next: (report) => {
        if (scope !== this.auth.scopeKey()) return;
        this.shiftReport.set(report);
        this.loadingShift.set(false);
      },
      error: (error: unknown) => {
        if (scope !== this.auth.scopeKey()) return;
        this.shiftReport.set(null);
        this.shiftError.set(
          error instanceof HttpErrorResponse && error.status === 404
            ? ''
            : apiErrorMessage(error, 'Shift status could not be confirmed. Refresh and try again.'),
        );
        this.loadingShift.set(false);
      },
    });
  }

  refreshShiftStatus() {
    this.loadShift();
  }

  openDetails(order: Order) {
    this.selectedOrder.set(order);
  }

  closeDetails() {
    this.selectedOrder.set(null);
  }

  initiateReturn() {
    const order = this.selectedOrder();
    if (!order || !this.canInitiateReturn() || this.isRefunded(order)) return;
    void this.router.navigate(['/refund'], { queryParams: { orderId: order.id } });
  }

  isRefunded(order: Order) {
    return this.refundedOrderIds().has(order.id);
  }

  @HostListener('document:keydown.escape')
  onEscape() {
    this.closeDetails();
  }

  paymentLabel(paymentType: Order['paymentType']) {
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

  unitPrice(item: OrderItem) {
    return item.quantity > 0 ? item.price / item.quantity : (item.product?.sellingPrice ?? 0);
  }

  downloadPdf() {
    this.document.defaultView?.print();
  }

  printInvoice() {
    this.document.defaultView?.print();
  }

  private dateRange(): { start: number | null; end: number | null } {
    const now = new Date();
    let start: Date | null = null;
    let end: Date | null = null;

    switch (this.dateFilter()) {
      case 'all':
        break;
      case 'today':
        start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
        end = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
        break;
      case 'week': {
        const day = (now.getDay() + 6) % 7;
        start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - day);
        end = new Date(start.getFullYear(), start.getMonth(), start.getDate() + 7);
        break;
      }
      case 'month':
        start = new Date(now.getFullYear(), now.getMonth(), 1);
        end = new Date(now.getFullYear(), now.getMonth() + 1, 1);
        break;
      case 'custom':
        start = this.parseDateInput(this.customStart());
        end = this.parseDateInput(this.customEnd());
        if (end) end.setDate(end.getDate() + 1);
        break;
    }

    return { start: start?.getTime() ?? null, end: end?.getTime() ?? null };
  }

  private parseDateInput(value: string): Date | null {
    if (!value) return null;
    const [year, month, day] = value.split('-').map(Number);
    return new Date(year, month - 1, day);
  }

  private timestamp(value: Order['createdAt']): number | null {
    const parsed = toDate(value);
    const timestamp = parsed?.getTime();
    return timestamp !== undefined && Number.isFinite(timestamp) ? timestamp : null;
  }
}
