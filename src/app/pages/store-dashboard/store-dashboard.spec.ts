import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { computed, signal } from '@angular/core';
import { of, throwError } from 'rxjs';
import { AuthService } from '../../core/auth.service';
import { StoreOperationsService } from '../../core/store-operations.service';
import { StoreDashboard } from './store-dashboard';

describe('StoreDashboard', () => {
  it('clears Store Manager tenant state when the assigned account logs out', async () => {
    const user = signal({
      id: 2,
      fullName: 'Manager',
      email: 'manager@example.com',
      role: 'ROLE_STORE_MANAGER',
      storeId: 7,
    } as {
      id: number;
      fullName: string;
      email: string;
      role: string;
      storeId: number;
    } | null);
    const api = {
      getStoreForEmployee: () => of({ id: 7, brand: 'Store', status: 'ACTIVE' }),
      getBranches: () => of([]),
      getProducts: () => of([{ id: 4, name: 'Product', sku: 'SKU', storeId: 7 }]),
      getCategories: () => of([]),
      getStoreEmployees: () => of([]),
      getInventory: () => of([]),
      getOrders: () => of([]),
      getRefunds: () => of([]),
      getShiftReports: () => of([]),
    };

    TestBed.configureTestingModule({
      imports: [StoreDashboard],
      providers: [
        {
          provide: AuthService,
          useValue: {
            user: () => user(),
            role: computed(() => (user() ? 'STORE_MANAGER' : null)),
            scopeKey: computed(() => {
              const current = user();
              return current ? `${current.id}:${current.storeId}` : 'anonymous';
            }),
          },
        },
        { provide: StoreOperationsService, useValue: api },
      ],
    });

    const fixture = TestBed.createComponent(StoreDashboard);
    fixture.detectChanges();
    await fixture.whenStable();
    expect(fixture.componentInstance.products()).toHaveLength(1);

    user.set(null);
    await fixture.whenStable();

    expect(fixture.componentInstance.store()).toBeNull();
    expect(fixture.componentInstance.products()).toEqual([]);
    expect(fixture.componentInstance.branches()).toEqual([]);
    expect(fixture.componentInstance.inventory()).toEqual([]);
    expect(fixture.componentInstance.employees()).toEqual([]);
    expect(fixture.componentInstance.orders()).toEqual([]);
  });

  it('lets catalog managers select a category by name when creating a product', async () => {
    const category = { id: 12, name: 'Drinks', storeId: 7 };
    const user = signal({
      id: 2,
      fullName: 'Manager',
      email: 'manager@example.com',
      role: 'ROLE_STORE_MANAGER',
      storeId: 7,
    });
    const api = {
      getStoreForEmployee: () => of({ id: 7, brand: 'Store', status: 'ACTIVE' }),
      getBranches: () => of([]),
      getProducts: () => of([]),
      getCategories: () => of([category, { name: 'Missing ID', storeId: 7 }]),
      getStoreEmployees: () => of([]),
      getInventory: () => of([]),
      getOrders: () => of([]),
      getRefunds: () => of([]),
      getShiftReports: () => of([]),
      createProduct: vi.fn(() => of({ id: 9 })),
    };

    TestBed.configureTestingModule({
      imports: [StoreDashboard],
      providers: [
        {
          provide: AuthService,
          useValue: {
            user: () => user(),
            role: computed(() => 'STORE_MANAGER'),
            scopeKey: computed(() => `${user().id}:${user().storeId}`),
          },
        },
        { provide: StoreOperationsService, useValue: api },
      ],
    });

    const fixture = TestBed.createComponent(StoreDashboard);
    fixture.detectChanges();
    await fixture.whenStable();
    const dashboard = fixture.componentInstance;

    dashboard.section.set('catalog');
    dashboard.openCreateProduct();
    dashboard.productDraft.set({
      sku: 'DRINK-1',
      name: 'Water',
      mrp: '10',
      description: '',
      sellingPrice: '8',
      brand: '',
      imageUrl: '',
      categoryId: '',
    });
    fixture.detectChanges();

    const categorySelect = fixture.nativeElement.querySelector(
      '#product-category',
    ) as HTMLSelectElement;
    expect(Array.from(categorySelect.options).map((option) => option.textContent?.trim())).toEqual([
      'Choose a category',
      'Drinks',
    ]);

    categorySelect.value = String(category.id);
    categorySelect.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    dashboard.saveProduct({ preventDefault: vi.fn() } as unknown as Event);

    expect(api.createProduct).toHaveBeenCalledWith(
      expect.objectContaining({ categoryId: category.id }),
    );
  });

  it('lets Store Managers create and edit branches but rejects store-level employee roles', async () => {
    const branch = {
      id: 3,
      name: 'Main',
      address: 'Street',
      phoneNumber: '061',
      email: 'main@example.com',
      workingDays: ['MONDAY'],
      openTime: '08:00:00',
      closeTime: '20:00:00',
      storeId: 7,
    };
    const api = {
      getStoreForEmployee: () => of({ id: 7, brand: 'Store', status: 'ACTIVE' }),
      getBranches: () => of([branch]),
      getProducts: () => of([]),
      getCategories: () => of([]),
      getStoreEmployees: () => of([]),
      getInventory: () => of([]),
      getOrders: () => of([]),
      getRefunds: () => of([]),
      getShiftReports: () => of([]),
      createBranch: vi.fn(() => of(branch)),
      updateBranch: vi.fn(() => of(branch)),
      createStoreEmployee: vi.fn(() => of({})),
      createBranchEmployee: vi.fn(() => of({})),
    };

    TestBed.configureTestingModule({
      imports: [StoreDashboard],
      providers: [
        {
          provide: AuthService,
          useValue: {
            user: () => ({ id: 2, fullName: 'Manager', storeId: 7 }),
            role: computed(() => 'STORE_MANAGER'),
            scopeKey: () => '2:ROLE_STORE_MANAGER:7',
          },
        },
        { provide: StoreOperationsService, useValue: api },
      ],
    });

    const fixture = TestBed.createComponent(StoreDashboard);
    fixture.detectChanges();
    await fixture.whenStable();
    const dashboard = fixture.componentInstance;

    expect(dashboard.canManageBranches()).toBe(true);
    dashboard.branchDraft.set({
      name: 'Second',
      address: 'Road',
      phoneNumber: '062',
      email: 'second@example.com',
      workingDays: ['MONDAY'],
      openTime: '09:00',
      closeTime: '18:00',
    });
    dashboard.saveBranch({ preventDefault: vi.fn() } as unknown as Event);
    dashboard.branchEditingId.set(branch.id);
    dashboard.saveBranch({ preventDefault: vi.fn() } as unknown as Event);

    expect(api.createBranch).toHaveBeenCalledWith(
      expect.objectContaining({ name: 'Second', openTime: '09:00:00' }),
    );
    expect(api.updateBranch).toHaveBeenCalledWith(
      branch.id,
      expect.objectContaining({ name: 'Second', closeTime: '18:00:00' }),
    );

    dashboard.employeeDraft.set({
      fullName: 'Not allowed',
      email: 'not-allowed@example.com',
      phone: '',
      password: 'password',
      role: 'ROLE_STORE_ADMIN',
      branchId: '3',
    });
    dashboard.saveEmployee({ preventDefault: vi.fn() } as unknown as Event);

    expect(api.createStoreEmployee).not.toHaveBeenCalled();
    expect(api.createBranchEmployee).not.toHaveBeenCalled();
    expect(dashboard.actionError()).toContain('Branch Managers and Branch Cashiers');
  });

  it('lets Store Admins edit and deactivate Store Manager accounts', async () => {
    const employee = {
      id: 8,
      fullName: 'Manager',
      email: 'manager@example.com',
      role: 'ROLE_STORE_MANAGER' as const,
      status: 'ACTIVE' as const,
    };
    const api = {
      getStoreForAdmin: () => of({ id: 7, brand: 'Store', status: 'ACTIVE' as const }),
      getBranches: () => of([]),
      getProducts: () => of([]),
      getCategories: () => of([]),
      getStoreEmployees: () => of([employee]),
      updateEmployee: vi.fn(() => of({ ...employee, status: 'DISABLED' as const })),
    };

    TestBed.configureTestingModule({
      imports: [StoreDashboard],
      providers: [
        {
          provide: AuthService,
          useValue: {
            user: () => ({ id: 1, fullName: 'Owner', storeId: 7 }),
            role: computed(() => 'STORE_ADMIN'),
            scopeKey: () => '1:ROLE_STORE_ADMIN:7',
          },
        },
        { provide: StoreOperationsService, useValue: api },
      ],
    });

    const fixture = TestBed.createComponent(StoreDashboard);
    fixture.detectChanges();
    await fixture.whenStable();
    const dashboard = fixture.componentInstance;

    expect(dashboard.canEditEmployee(employee)).toBe(true);
    dashboard.editEmployee(employee);
    expect(dashboard.employeeEditing()).toEqual(employee);
    expect(dashboard.employeeRolesForEdit()).toContain('ROLE_STORE_MANAGER');

    vi.spyOn(window, 'confirm').mockReturnValue(true);
    dashboard.toggleEmployeeStatus(employee);

    expect(api.updateEmployee).toHaveBeenCalledWith(
      employee.id,
      expect.objectContaining({ role: 'ROLE_STORE_MANAGER', status: 'DISABLED' }),
    );
  });

  it('clears tenant data and reports access denied when an operation returns 403', async () => {
    const user = signal({
      id: 1,
      fullName: 'Owner',
      email: 'owner@example.com',
      role: 'ROLE_STORE_ADMIN',
      storeId: 7,
    });
    const scopeKey = computed(() => `${user().id}:${user().storeId}`);
    const auth = {
      user: () => user(),
      role: computed(() => 'STORE_ADMIN'),
      scopeKey,
    };
    const api = {
      getStoreForAdmin: () => of({ id: 7, brand: 'Store', status: 'ACTIVE' }),
      getStoreForEmployee: () => of({ id: 7, brand: 'Store', status: 'ACTIVE' }),
      getBranches: () =>
        of([
          {
            id: 3,
            name: 'Main',
            address: 'Street',
            phoneNumber: '061',
            email: 'main@example.com',
            workingDays: ['MONDAY'],
            openTime: '08:00:00',
            closeTime: '20:00:00',
            storeId: 7,
          },
        ]),
      getBranch: vi.fn(),
      getProducts: () => of([{ id: 4, name: 'Product', sku: 'SKU', storeId: 7 }]),
      getCategories: () => of([]),
      getStoreEmployees: () => of([]),
      getBranchEmployees: () => of([]),
      getInventory: () => of([]),
      getOrders: () => of([]),
      getRefunds: () => of([]),
      getShiftReports: () => of([]),
      deleteProduct: () => throwError(() => new HttpErrorResponse({ status: 403 })),
    };

    TestBed.configureTestingModule({
      imports: [StoreDashboard],
      providers: [
        { provide: AuthService, useValue: auth },
        { provide: StoreOperationsService, useValue: api },
      ],
    });

    const fixture = TestBed.createComponent(StoreDashboard);
    fixture.detectChanges();
    await fixture.whenStable();

    expect(fixture.componentInstance.store()?.id).toBe(7);
    expect(fixture.componentInstance.products()).toHaveLength(1);

    fixture.componentInstance.requestDelete({ type: 'product', id: 4 });
    fixture.componentInstance.confirmDelete();

    expect(fixture.componentInstance.store()).toBeNull();
    expect(fixture.componentInstance.products()).toEqual([]);
    expect(fixture.componentInstance.actionError()).toContain('do not have permission');
    expect(fixture.componentInstance.notice()).toBe('');
  });

  it('limits a Branch Manager workspace to assigned branch data and cashier actions', async () => {
    const assignedBranch = {
      id: 7,
      name: 'Assigned branch',
      address: 'Street',
      phoneNumber: '061',
      email: 'branch@example.com',
      workingDays: ['MONDAY'],
      openTime: '08:00:00',
      closeTime: '20:00:00',
      storeId: 2,
    };
    const user = {
      id: 9,
      fullName: 'Branch Manager',
      email: 'manager@example.com',
      role: 'ROLE_BRANCH_MANAGER',
      storeId: 2,
      branchId: 7,
    };
    const api = {
      getBranch: vi.fn(() => of(assignedBranch)),
      getStoreForEmployee: vi.fn(),
      getBranches: vi.fn(),
      getProducts: vi.fn(() =>
        of([
          { id: 1, name: 'Assigned product', sku: 'A', categoryId: 5, storeId: 2 },
          { id: 2, name: 'Not assigned product', sku: 'B', categoryId: 6, storeId: 2 },
        ]),
      ),
      getCategories: vi.fn(() =>
        of([
          { id: 5, name: 'Drinks', storeId: 2 },
          { id: 6, name: 'Snacks', storeId: 2 },
        ]),
      ),
      getBranchEmployees: vi.fn(() =>
        of([
          {
            id: 11,
            fullName: 'Branch Cashier',
            email: 'cashier@example.com',
            role: 'ROLE_BRANCH_CASHIER',
            branchId: 7,
          },
        ]),
      ),
      getInventory: vi.fn(() => of([{ id: 1, branchId: 7, productId: 1, quantity: 3 }])),
      getOrders: vi.fn(() => of([])),
      getRefunds: vi.fn(() => of([])),
      getShiftReports: vi.fn(() => of([])),
      createBranchEmployee: vi.fn(() => of({})),
    };
    const auth = {
      user: () => user,
      role: computed(() => 'BRANCH_MANAGER'),
      scopeKey: () => '9:ROLE_BRANCH_MANAGER:2:7:ACTIVE',
    };

    TestBed.configureTestingModule({
      imports: [StoreDashboard],
      providers: [
        { provide: AuthService, useValue: auth },
        { provide: StoreOperationsService, useValue: api },
      ],
    });

    const fixture = TestBed.createComponent(StoreDashboard);
    fixture.detectChanges();
    await fixture.whenStable();
    const dashboard = fixture.componentInstance;

    expect(api.getBranch).toHaveBeenCalledWith(7);
    expect(api.getBranchEmployees).toHaveBeenCalledWith(7, 'ROLE_BRANCH_CASHIER');
    expect(api.getProducts).toHaveBeenCalledWith(2);
    expect(api.getCategories).not.toHaveBeenCalled();
    expect(api.getInventory).toHaveBeenCalledWith(7);
    expect(api.getStoreForEmployee).not.toHaveBeenCalled();
    expect(api.getBranches).not.toHaveBeenCalled();
    expect(dashboard.branches().map((branch) => branch.id)).toEqual([7]);
    expect(dashboard.employees().map((employee) => employee.id)).toEqual([11]);
    expect(dashboard.products().map((product) => product.id)).toEqual([1]);
    expect(dashboard.canManageBranches()).toBe(false);
    expect(dashboard.canManageInventory()).toBe(true);
    expect(dashboard.canViewCatalog()).toBe(true);
    expect(dashboard.canManageCatalog()).toBe(false);
    expect(dashboard.availableCategories()).toEqual([]);

    dashboard.selectSection('catalog');
    fixture.detectChanges();
    const workspaceText = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(workspaceText).toContain('Assigned product');
    expect(workspaceText).not.toContain('Not assigned product');
    expect(workspaceText).not.toContain('Categories');
    expect(workspaceText).not.toContain('Drinks');
    expect(workspaceText).not.toContain('Snacks');
    expect(workspaceText).not.toContain('Add product');
    expect(workspaceText).not.toContain('Add category');
    expect(
      Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('button')).some(
        (button) => ['Edit', 'Delete'].includes(button.textContent?.trim() ?? ''),
      ),
    ).toBe(false);

    dashboard.employeeDraft.set({
      fullName: 'New user',
      email: 'new@example.com',
      phone: '',
      password: 'password',
      role: 'ROLE_BRANCH_CASHIER',
      branchId: '8',
    });
    dashboard.updateEmployeeField('role', 'ROLE_BRANCH_MANAGER');
    dashboard.saveEmployee({ preventDefault: vi.fn() } as unknown as Event);

    expect(api.createBranchEmployee).not.toHaveBeenCalled();
    expect(dashboard.actionError()).toContain('ROLE_BRANCH_CASHIER');

    dashboard.employeeDraft.set({
      fullName: 'New cashier',
      email: 'new-cashier@example.com',
      phone: '',
      password: 'password',
      role: 'ROLE_BRANCH_CASHIER',
      branchId: '8',
    });
    dashboard.saveEmployee({ preventDefault: vi.fn() } as unknown as Event);

    expect(api.createBranchEmployee).toHaveBeenCalledWith(
      7,
      expect.objectContaining({
        branchId: 7,
        role: 'ROLE_BRANCH_CASHIER',
      }),
    );
    await fixture.whenStable();

    dashboard.selectBranch('8');
    expect(dashboard.branches()).toEqual([]);
    expect(dashboard.inventory()).toEqual([]);
    expect(dashboard.actionError()).toContain('assigned branch');
  });

  it('clears Branch Manager data when the assigned branch endpoint returns 404', async () => {
    const user = {
      id: 9,
      fullName: 'Branch Manager',
      email: 'manager@example.com',
      role: 'ROLE_BRANCH_MANAGER',
      storeId: 2,
      branchId: 7,
    };
    const api = {
      getBranch: () =>
        of({
          id: 7,
          name: 'Assigned branch',
          address: 'Street',
          phoneNumber: '061',
          email: 'branch@example.com',
          workingDays: ['MONDAY'],
          openTime: '08:00:00',
          closeTime: '20:00:00',
          storeId: 2,
        }),
      getProducts: () => of([{ id: 1, name: 'Product', sku: 'A', storeId: 2 }]),
      getCategories: () => of([]),
      getBranchEmployees: () =>
        of([
          {
            id: 11,
            fullName: 'Branch Cashier',
            email: 'cashier@example.com',
            role: 'ROLE_BRANCH_CASHIER',
            branchId: 7,
          },
        ]),
      getInventory: () => throwError(() => new HttpErrorResponse({ status: 404 })),
      getOrders: () => of([]),
      getRefunds: () => of([]),
      getShiftReports: () => of([]),
    };

    TestBed.configureTestingModule({
      imports: [StoreDashboard],
      providers: [
        {
          provide: AuthService,
          useValue: {
            user: () => user,
            role: computed(() => 'BRANCH_MANAGER'),
            scopeKey: () => '9:ROLE_BRANCH_MANAGER:2:7:ACTIVE',
          },
        },
        { provide: StoreOperationsService, useValue: api },
      ],
    });

    const fixture = TestBed.createComponent(StoreDashboard);
    fixture.detectChanges();
    await fixture.whenStable();

    expect(fixture.componentInstance.branches()).toEqual([]);
    expect(fixture.componentInstance.employees()).toEqual([]);
    expect(fixture.componentInstance.orders()).toEqual([]);
    expect(fixture.componentInstance.actionError()).toContain('could not be found');
  });
});
