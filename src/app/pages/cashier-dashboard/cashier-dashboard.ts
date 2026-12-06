import { CurrencyPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { distinctUntilChanged, forkJoin, skip } from 'rxjs';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { AuthService } from '../../core/auth.service';
import { BranchService } from '../../core/branch.service';
import { Customer, Order, PaymentType, Product, ShiftReport } from '../../core/models';
import { CustomerService } from '../../core/customer.service';
import { OrderService } from '../../core/order.service';
import { ProductService } from '../../core/product.service';
import { StoreOperationsService } from '../../core/store-operations.service';
import { ShiftReportService } from '../../core/shift-report.service';
import { apiErrorMessage } from '../../core/api-error-message';
import { apiValidationErrors } from '../../core/api-validation';
import { toDate } from '../../core/loyalty';
import { CustomerForm } from '../../shared/customer-form';
import { TranslatePipe } from '../../core/translate.pipe';
import { HlmButton } from '@spartan-ng/helm/button';

interface CashierProduct extends Product {
  availableQuantity: number;
}

interface CartItem {
  product: CashierProduct;
  quantity: number;
}

@Component({
  selector: 'app-cashier-dashboard',
  imports: [CurrencyPipe, CustomerForm, HlmButton, TranslatePipe],
  templateUrl: './cashier-dashboard.html',
  styleUrl: './cashier-dashboard.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CashierDashboard {
  private readonly auth = inject(AuthService);
  private readonly branches = inject(BranchService);
  private readonly customersApi = inject(CustomerService);
  private readonly ordersApi = inject(OrderService);
  private readonly productsApi = inject(ProductService);
  private readonly storeApi = inject(StoreOperationsService);
  private readonly shiftsApi = inject(ShiftReportService);

  readonly canCreateCustomers = this.auth.canCreateCustomers;
  readonly products = signal<CashierProduct[]>([]);
  readonly recentOrders = signal<Order[]>([]);
  readonly shiftReport = signal<ShiftReport | null>(null);
  readonly customers = signal<Customer[]>([]);
  readonly cart = signal<CartItem[]>([]);
  readonly search = signal('');
  readonly selectedCustomerId = signal<number | null>(null);
  readonly paymentType = signal<PaymentType>('CASH');
  readonly loadingProducts = signal(true);
  readonly loadingOrders = signal(true);
  readonly loadingCustomers = signal(true);
  readonly loadingShift = signal(true);
  readonly shiftActionPending = signal(false);
  readonly submitting = signal(false);
  readonly showCustomerForm = signal(false);
  readonly orderError = signal('');
  readonly customerError = signal('');
  readonly error = signal('');
  readonly success = signal('');
  readonly shiftError = signal('');
  readonly shiftActionError = signal('');
  readonly shiftActive = computed(
    () => this.shiftReport() != null && this.shiftReport()?.shiftEnd == null,
  );
  readonly canStartShift = computed(
    () => !this.loadingShift() && !this.shiftError() && !this.shiftActive(),
  );

  readonly filteredProducts = computed(() => {
    const query = this.search().trim().toLocaleLowerCase();
    if (!query) return this.products();
    return this.products().filter((product) =>
      [product.name, product.sku, product.brand ?? '']
        .join(' ')
        .toLocaleLowerCase()
        .includes(query),
    );
  });
  readonly itemCount = computed(() =>
    this.cart().reduce((total, item) => total + item.quantity, 0),
  );
  readonly subtotal = computed(() =>
    this.cart().reduce(
      (total, item) => total + (item.product.sellingPrice ?? 0) * item.quantity,
      0,
    ),
  );
  readonly total = computed(() => this.subtotal());

  constructor() {
    this.loadProducts();
    this.loadOrders();
    this.loadCustomers();
    this.loadShift();
    toObservable(computed(() => this.auth.scopeKey()))
      .pipe(distinctUntilChanged(), skip(1), takeUntilDestroyed())
      .subscribe(() => {
        this.clearTenantState();
        if (this.auth.isLoggedIn() && this.auth.role() === 'BRANCH_CASHIER') {
          this.loadProducts();
          this.loadOrders();
          this.loadCustomers();
          this.loadShift();
        }
      });
  }

  private clearTenantState() {
    this.products.set([]);
    this.recentOrders.set([]);
    this.shiftReport.set(null);
    this.customers.set([]);
    this.cart.set([]);
    this.search.set('');
    this.selectedCustomerId.set(null);
    this.loadingProducts.set(false);
    this.loadingOrders.set(false);
    this.loadingCustomers.set(false);
    this.loadingShift.set(false);
    this.shiftActionPending.set(false);
    this.submitting.set(false);
    this.orderError.set('');
    this.customerError.set('');
    this.error.set('');
    this.success.set('');
    this.shiftError.set('');
    this.shiftActionError.set('');
    this.showCustomerForm.set(false);
  }

  loadShift() {
    this.shiftReport.set(null);
    this.shiftError.set('');
    this.loadingShift.set(true);
    const scope = this.auth.scopeKey();
    if (this.auth.role() !== 'BRANCH_CASHIER') {
      this.loadingShift.set(false);
      return;
    }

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

  startShift() {
    if (
      this.shiftActive() ||
      this.loadingShift() ||
      this.shiftError() ||
      this.shiftActionPending()
    ) {
      return;
    }
    this.shiftActionError.set('');
    this.shiftActionPending.set(true);
    const scope = this.auth.scopeKey();
    this.shiftsApi.start().subscribe({
      next: () => {
        if (scope !== this.auth.scopeKey()) return;
        this.shiftActionPending.set(false);
        this.loadShift();
      },
      error: (error: unknown) => {
        if (scope !== this.auth.scopeKey()) return;
        this.shiftActionPending.set(false);
        this.shiftActionError.set(
          error instanceof HttpErrorResponse && error.status === 409
            ? 'A shift could not be started because the shift status changed. Refresh and try again.'
            : apiErrorMessage(error, 'The shift could not be started. Please try again.'),
        );
        this.loadShift();
      },
    });
  }

  openCustomerForm() {
    if (this.canCreateCustomers()) this.showCustomerForm.set(true);
  }

  onCustomerSaved(_customer: Customer) {
    if (_customer.id != null) {
      this.customers.update((customers) => [
        ...customers.filter((customer) => customer.id !== _customer.id),
        _customer,
      ]);
      this.selectedCustomerId.set(_customer.id);
    }
    this.showCustomerForm.set(false);
    this.success.set('Customer created successfully.');
  }

  loadCustomers() {
    const scope = this.auth.scopeKey();
    this.customers.set([]);
    this.selectedCustomerId.set(null);
    this.customerError.set('');
    this.loadingCustomers.set(true);
    if (!this.auth.canAccessCustomers()) {
      this.loadingCustomers.set(false);
      return;
    }

    this.customersApi.getAll().subscribe({
      next: (customers) => {
        if (scope !== this.auth.scopeKey()) return;
        this.customers.set(customers);
        this.loadingCustomers.set(false);
      },
      error: (error: unknown) => {
        if (scope !== this.auth.scopeKey()) return;
        this.customers.set([]);
        this.customerError.set(
          apiErrorMessage(error, 'Customers could not be loaded. Please try again.'),
        );
        this.loadingCustomers.set(false);
      },
    });
  }

  selectCustomer(event: Event) {
    const id = Number((event.target as HTMLSelectElement).value);
    this.selectedCustomerId.set(Number.isInteger(id) && id > 0 ? id : null);
  }

  loadProducts() {
    const user = this.auth.user();
    const branchId = user?.branchId;
    const scope = this.auth.scopeKey();
    this.products.set([]);
    this.cart.set([]);
    this.loadingProducts.set(true);
    if (branchId == null) {
      this.error.set('Your account is not assigned to a branch. Please sign in again.');
      this.loadingProducts.set(false);
      return;
    }

    this.branches.getById(branchId).subscribe({
      next: (branch) => {
        if (scope !== this.auth.scopeKey()) return;
        if (branch.id !== branchId || (user?.storeId != null && branch.storeId !== user.storeId)) {
          this.products.set([]);
          this.cart.set([]);
          this.error.set('The branch does not belong to your assigned store.');
          this.loadingProducts.set(false);
          return;
        }
        forkJoin({
          products: this.productsApi.getByStore(branch.storeId),
          inventory: this.storeApi.getInventory(branchId),
        }).subscribe({
          next: ({ products, inventory }) => {
            if (scope !== this.auth.scopeKey()) return;
            if (inventory.some((entry) => entry.branchId !== branchId)) {
              this.products.set([]);
              this.cart.set([]);
              this.error.set('Inventory data contains items outside your assigned branch.');
              this.loadingProducts.set(false);
              return;
            }
            const quantities = new Map(
              inventory.map((entry) => [entry.productId, Math.max(0, entry.quantity)]),
            );
            const branchProducts = products
              .filter(
                (product) =>
                  quantities.has(product.id) &&
                  (product.storeId == null || product.storeId === branch.storeId),
              )
              .map((product) => ({
                ...product,
                availableQuantity: Math.max(0, Math.floor(quantities.get(product.id) ?? 0)),
              }));
            this.products.set(branchProducts);
            const availableProductIds = new Set(branchProducts.map((product) => product.id));
            this.cart.update((items) =>
              items
                .filter((item) => availableProductIds.has(item.product.id))
                .map((item) => {
                  const product = branchProducts.find((entry) => entry.id === item.product.id)!;
                  return {
                    product,
                    quantity: Math.min(item.quantity, product.availableQuantity),
                  };
                })
                .filter((item) => item.quantity > 0),
            );
            this.loadingProducts.set(false);
          },
          error: (error: unknown) => {
            if (scope !== this.auth.scopeKey()) return;
            this.products.set([]);
            this.cart.set([]);
            this.error.set(
              apiErrorMessage(
                error,
                'Products and branch inventory could not be loaded. Please try again.',
              ),
            );
            this.loadingProducts.set(false);
          },
        });
      },
      error: (error: unknown) => {
        if (scope !== this.auth.scopeKey()) return;
        this.products.set([]);
        this.cart.set([]);
        this.error.set(
          apiErrorMessage(error, 'Branch details could not be loaded. Please try again.'),
        );
        this.loadingProducts.set(false);
      },
    });
  }

  loadOrders() {
    const user = this.auth.user();
    const scope = this.auth.scopeKey();
    this.loadingOrders.set(true);
    this.recentOrders.set([]);
    this.orderError.set('');
    if (user?.branchId == null || user.id == null) {
      this.orderError.set('Unable to identify your cashier and branch.');
      this.loadingOrders.set(false);
      return;
    }

    this.ordersApi.getByBranch(user.branchId).subscribe({
      next: (orders) => {
        if (scope !== this.auth.scopeKey()) return;
        this.recentOrders.set(
          orders
            .filter(
              (order) =>
                (order.branch?.id ?? order.branchId) === user.branchId &&
                (order.cashier?.id ?? order.cashierId) === user.id,
            )
            .sort(
              (a, b) =>
                (toDate(b.createdAt)?.getTime() ?? 0) - (toDate(a.createdAt)?.getTime() ?? 0),
            )
            .slice(0, 5),
        );
        this.loadingOrders.set(false);
      },
      error: (error: unknown) => {
        if (scope !== this.auth.scopeKey()) return;
        this.recentOrders.set([]);
        this.orderError.set(
          apiErrorMessage(error, 'Your recent orders could not be loaded. Please try again.'),
        );
        this.loadingOrders.set(false);
      },
    });
  }

  addProduct(product: CashierProduct) {
    if (!this.shiftActive() || this.loadingShift()) {
      this.error.set('Start an active shift before creating an order.');
      return;
    }
    if (
      product.sellingPrice == null ||
      !Number.isFinite(product.sellingPrice) ||
      product.sellingPrice <= 0 ||
      Math.floor(product.availableQuantity) <= 0
    ) {
      this.error.set(`${product.name} is not available in this branch.`);
      return;
    }

    this.cart.update((items) => {
      const current = items.find((item) => item.product.id === product.id);
      if (current) {
        if (current.quantity >= Math.floor(product.availableQuantity)) return items;
        return items.map((item) =>
          item.product.id === product.id ? { ...item, product, quantity: item.quantity + 1 } : item,
        );
      }
      return [...items, { product, quantity: 1 }];
    });
    this.error.set('');
  }

  changeQuantity(productId: number, amount: number) {
    this.cart.update((items) =>
      items
        .map((item) =>
          item.product.id === productId
            ? {
                ...item,
                quantity: Math.max(
                  0,
                  Math.min(Math.floor(item.product.availableQuantity), item.quantity + amount),
                ),
              }
            : item,
        )
        .filter((item) => item.quantity > 0),
    );
  }

  removeProduct(productId: number) {
    this.cart.update((items) => items.filter((item) => item.product.id !== productId));
  }

  clearCart() {
    if (!this.cart().length || !window.confirm('Are you sure you want to clear the cart?')) return;
    this.cart.set([]);
  }

  isAtStockLimit(product: CashierProduct) {
    return (
      (this.cart().find((item) => item.product.id === product.id)?.quantity ?? 0) >=
      product.availableQuantity
    );
  }

  startNewOrder() {
    this.cart.set([]);
    this.error.set('');
    this.success.set('');
  }

  proceedPayment() {
    if (!this.cart().length || this.submitting()) return;
    if (
      this.cart().some(
        ({ product, quantity }) =>
          !Number.isInteger(quantity) ||
          quantity <= 0 ||
          product.sellingPrice == null ||
          !Number.isFinite(product.sellingPrice * quantity) ||
          product.sellingPrice * quantity <= 0,
      )
    ) {
      this.error.set('Each order item must have a positive quantity and amount.');
      return;
    }
    if (!this.shiftActive() || this.loadingShift()) {
      this.error.set('An active shift is required to create an order.');
      return;
    }
    if (!this.auth.canRefund()) {
      this.error.set('Order creation is only available to cashiers assigned to a branch.');
      return;
    }

    this.error.set('');
    this.success.set('');
    this.submitting.set(true);
    const scope = this.auth.scopeKey();
    const selectedCustomer = this.customers().find(
      (customer) => customer.id === this.selectedCustomerId(),
    );
    this.ordersApi
      .createOrder({
        customer: selectedCustomer?.id != null ? { id: selectedCustomer.id } : null,
        paymentType: this.paymentType(),
        items: this.cart().map(({ product, quantity }) => ({
          productId: product.id,
          quantity,
          price: (product.sellingPrice ?? 0) * quantity,
        })),
      })
      .subscribe({
        next: (order) => {
          if (scope !== this.auth.scopeKey()) return;
          this.submitting.set(false);
          this.success.set(`Order #${order.id} created successfully.`);
          this.cart.set([]);
          this.selectedCustomerId.set(null);
          this.loadProducts();
          this.loadOrders();
        },
        error: (error: unknown) => {
          if (scope !== this.auth.scopeKey()) return;
          this.submitting.set(false);
          if (error instanceof HttpErrorResponse && [400, 409].includes(error.status)) {
            const message = this.responseMessage(error);
            const isShiftError = /shift|session/i.test(message);
            const isStockError = /stock|inventory|quantity/i.test(message);
            this.error.set(
              isShiftError
                ? 'Order rejected: your shift is inactive or has ended. Shift status was refreshed.'
                : isStockError
                  ? 'Order rejected: there is not enough stock. Branch inventory was refreshed.'
                  : error.status === 409
                    ? 'Order rejected: stock or shift state changed. Shift status and branch inventory were refreshed.'
                    : message
                      ? `Order rejected: ${message}`
                      : 'Order rejected: one or more items, quantities or prices are no longer valid.',
            );
            this.loadProducts();
            this.loadShift();
            return;
          }
          this.error.set(
            apiErrorMessage(
              error,
              'The order could not be created. Please check your connection and retry.',
            ),
          );
        },
      });
  }

  private responseMessage(error: HttpErrorResponse) {
    if (typeof error.error === 'string') return error.error;
    if (error.error && typeof error.error.detail === 'string') return error.error.detail;
    if (error.error && typeof error.error.message === 'string') return error.error.message;
    const errors = apiValidationErrors(error);
    if (errors) return Object.values(errors).join(', ');
    return '';
  }

  productInitial(product: Product) {
    return product.name.trim().charAt(0).toUpperCase() || '?';
  }
}
