import { DatePipe, DOCUMENT } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { HlmButton } from '@spartan-ng/helm/button';
import { TranslatePipe } from '../../core/translate.pipe';
import { finalize } from 'rxjs';
import {
  AccountStatus,
  AdminAuditLog,
  AdminDashboardData,
  AdminStore,
  AdminUser,
  AdminUserCreateRequest,
  AdminUserRole,
  Branch,
  CreatableAdminUserRole,
  StoreStatus,
  SupportReport,
  SupportReportStatus,
  SystemSetting,
} from '../../core/admin.models';
import { AdminService } from '../../core/admin.service';
import { AuthService } from '../../core/auth.service';
import { apiErrorMessage } from '../../core/api-error-message';
import { apiValidationErrors } from '../../core/api-validation';

type AdminSection = 'dashboard' | 'stores' | 'users' | 'support' | 'audit' | 'settings';
type AdminUserDraft = Omit<AdminUserCreateRequest, 'role'> & {
  role: CreatableAdminUserRole | '';
};

const USER_ROLES: AdminUserRole[] = [
  'ROLE_ADMIN',
  'ROLE_STORE_ADMIN',
  'ROLE_STORE_MANAGER',
  'ROLE_BRANCH_MANAGER',
  'ROLE_BRANCH_CASHIER',
];
const CREATABLE_USER_ROLES = USER_ROLES.filter(
  (role): role is CreatableAdminUserRole => role !== 'ROLE_ADMIN',
);
const STORE_STATUSES: StoreStatus[] = ['PENDING', 'ACTIVE', 'BLOCKED'];
const ACCOUNT_STATUSES: AccountStatus[] = ['ACTIVE', 'DISABLED'];
const SUPPORT_STATUSES: SupportReportStatus[] = ['OPEN', 'IN_PROGRESS', 'RESOLVED', 'REJECTED'];

function isAdminUserRole(value: string): value is AdminUserRole {
  return USER_ROLES.some((role) => role === value);
}

function isCreatableUserRole(value: string): value is CreatableAdminUserRole {
  return CREATABLE_USER_ROLES.some((role) => role === value);
}

@Component({
  selector: 'app-admin-console',
  imports: [DatePipe, HlmButton, TranslatePipe],
  templateUrl: './admin-console.html',
  styleUrl: './admin-console.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AdminConsole {
  private api = inject(AdminService);
  private auth = inject(AuthService);
  private document = inject(DOCUMENT);
  private userBranchesRequest = 0;

  readonly sections: { id: AdminSection; label: string }[] = [
    { id: 'dashboard', label: 'Dashboard' },
    { id: 'stores', label: 'Stores' },
    { id: 'users', label: 'Users' },
    { id: 'support', label: 'Support reports' },
    { id: 'audit', label: 'Audit log' },
    { id: 'settings', label: 'System settings' },
  ];
  readonly userRoles = USER_ROLES;
  readonly creatableUserRoles = CREATABLE_USER_ROLES;
  readonly storeStatuses = STORE_STATUSES;
  readonly accountStatuses = ACCOUNT_STATUSES;
  readonly supportStatuses = SUPPORT_STATUSES;
  readonly isPlatformAdmin = this.auth.isAdmin;

  readonly section = signal<AdminSection>('dashboard');
  readonly loading = signal(false);
  readonly error = signal('');
  readonly actionError = signal('');
  readonly fieldErrors = signal<Record<string, string>>({});
  readonly notice = signal('');
  readonly actionBusy = signal('');

  readonly dashboard = signal<AdminDashboardData | null>(null);
  readonly stores = signal<AdminStore[]>([]);
  readonly selectedStore = signal<AdminStore | null>(null);
  readonly storeDetailLoading = signal(false);
  readonly storeDetailError = signal('');
  readonly storeQuery = signal('');
  readonly storeStatus = signal<StoreStatus | ''>('');
  readonly branchStoreId = signal<number | null>(null);
  readonly branches = signal<Branch[]>([]);
  readonly branchesLoading = signal(false);
  readonly branchesError = signal('');

  readonly users = signal<AdminUser[]>([]);
  readonly userQuery = signal('');
  readonly userRole = signal<AdminUserRole | ''>('');
  readonly userStatus = signal<AccountStatus | ''>('');
  readonly showUserForm = signal(false);
  readonly userStores = signal<AdminStore[]>([]);
  readonly userStoresLoading = signal(false);
  readonly userStoresError = signal('');
  readonly userBranches = signal<Branch[]>([]);
  readonly userBranchesLoading = signal(false);
  readonly userBranchesError = signal('');
  readonly userDraft = signal<AdminUserDraft>({
    fullName: '',
    email: '',
    password: '',
    role: '',
  });

  readonly supportReports = signal<SupportReport[]>([]);
  readonly supportStatus = signal<SupportReportStatus | ''>('');
  readonly auditLogs = signal<AdminAuditLog[]>([]);
  readonly settings = signal<SystemSetting[]>([]);
  readonly settingDrafts = signal<Record<string, string>>({});

  constructor() {
    this.loadDashboard();
  }

  selectSection(section: AdminSection) {
    this.section.set(section);
    this.error.set('');
    this.actionError.set('');
    this.notice.set('');

    switch (section) {
      case 'dashboard':
        this.loadDashboard();
        break;
      case 'stores':
        this.loadStores();
        break;
      case 'users':
        this.loadUsers();
        break;
      case 'support':
        this.loadSupportReports();
        break;
      case 'audit':
        this.loadAuditLogs();
        break;
      case 'settings':
        this.loadSettings();
        break;
    }
  }

  sectionLabel() {
    return this.sections.find((item) => item.id === this.section())?.label ?? 'Dashboard';
  }

  loadDashboard() {
    this.startLoading();
    this.dashboard.set(null);
    this.api
      .getDashboard()
      .pipe(finalize(() => this.loading.set(false)))
      .subscribe({
        next: (data) => this.dashboard.set(data),
        error: (error: unknown) => {
          this.dashboard.set(null);
          this.error.set(apiErrorMessage(error, 'Unable to load admin dashboard data. Try again.'));
        },
      });
  }

  loadStores() {
    this.startLoading();
    this.stores.set([]);
    this.branches.set([]);
    this.api
      .getStores(this.storeQuery(), this.storeStatus())
      .pipe(finalize(() => this.loading.set(false)))
      .subscribe({
        next: (stores) => {
          this.stores.set(stores);
          const eligibleStoreId = this.branchStores(stores)[0]?.id ?? null;
          if (!this.branchStores(stores).some((store) => store.id === this.branchStoreId())) {
            this.branchStoreId.set(eligibleStoreId);
            if (eligibleStoreId !== null) this.loadBranches(eligibleStoreId);
            else this.branches.set([]);
          }
        },
        error: (error: unknown) => {
          this.stores.set([]);
          this.branches.set([]);
          this.error.set(
            apiErrorMessage(error, 'Unable to load stores. Check the backend and try again.'),
          );
        },
      });
  }

  branchStores(stores = this.stores()) {
    return stores;
  }

  branchStoreLabel() {
    return this.branchStores().find((store) => store.id === this.branchStoreId())?.name ?? '';
  }

  viewBranches(store: AdminStore) {
    if (!this.branchStores().some((item) => item.id === store.id)) return;
    this.branchStoreId.set(store.id);
    this.loadBranches(store.id);
  }

  loadBranches(storeId: number) {
    this.branches.set([]);
    this.branchesLoading.set(true);
    this.branchesError.set('');
    this.api
      .getBranches(storeId)
      .pipe(finalize(() => this.branchesLoading.set(false)))
      .subscribe({
        next: (branches) => this.branches.set(branches),
        error: (error: unknown) => {
          this.branches.set([]);
          this.branchesError.set(apiErrorMessage(error, 'Unable to load branches for this store.'));
        },
      });
  }

  setStoreStatus(value: string) {
    this.storeStatus.set(STORE_STATUSES.find((status) => status === value) ?? '');
  }

  openStore(store: AdminStore) {
    this.selectedStore.set(store);
    this.storeDetailLoading.set(true);
    this.storeDetailError.set('');
    this.api
      .getStore(store.id)
      .pipe(finalize(() => this.storeDetailLoading.set(false)))
      .subscribe({
        next: (details) => this.selectedStore.set(details),
        error: (error: unknown) =>
          this.storeDetailError.set(apiErrorMessage(error, 'Unable to load store details.')),
      });
  }

  updateStoreStatus(store: AdminStore, status: StoreStatus) {
    if (!this.auth.isAdmin()) {
      this.actionFailure('Only a platform administrator can moderate stores.');
      return;
    }
    if (status === 'BLOCKED' && !this.confirm(`Reject or block "${store.name}"?`)) return;
    this.runAction(`store:${store.id}`);
    this.api.updateStoreStatus(store.id, status).subscribe({
      next: () => {
        this.stores.update((items) =>
          items.map((item) => (item.id === store.id ? { ...item, status } : item)),
        );
        if (this.selectedStore()?.id === store.id) {
          this.selectedStore.update((selected) => (selected ? { ...selected, status } : null));
        }
        this.actionSuccess('Store status updated.');
      },
      error: (error: unknown) => this.actionFailure('Unable to update the store status.', error),
    });
  }

  loadUsers() {
    this.startLoading();
    this.users.set([]);
    this.api
      .getUsers({ query: this.userQuery(), role: this.userRole(), status: this.userStatus() })
      .pipe(finalize(() => this.loading.set(false)))
      .subscribe({
        next: (users) => {
          this.users.set(users);
        },
        error: (error: unknown) => {
          this.users.set([]);
          this.error.set(
            apiErrorMessage(error, 'Unable to load users. Check the backend and try again.'),
          );
        },
      });
  }

  setUserRoleFilter(value: string) {
    this.userRole.set(isAdminUserRole(value) ? value : '');
  }

  setUserStatusFilter(value: string) {
    this.userStatus.set(ACCOUNT_STATUSES.find((status) => status === value) ?? '');
  }

  toggleUserForm() {
    const show = !this.showUserForm();
    this.showUserForm.set(show);
    if (show) {
      this.fieldErrors.set({});
      this.userDraft.update((draft) => ({ ...draft, role: '', branchId: undefined }));
      this.clearUserBranches();
    }
    if (show && this.userStores().length === 0) this.loadUserStores();
  }

  loadUserStores() {
    this.userStores.set([]);
    this.userStoresLoading.set(true);
    this.userStoresError.set('');
    this.api
      .getStores()
      .pipe(finalize(() => this.userStoresLoading.set(false)))
      .subscribe({
        next: (stores) => this.userStores.set(stores),
        error: (error: unknown) =>
          this.userStoresError.set(
            apiErrorMessage(error, 'Unable to load stores for the new user.'),
          ),
      });
  }

  creatableStores() {
    return this.userStores();
  }

  updateUserDraft(field: 'fullName' | 'email' | 'password' | 'phone', value: string) {
    this.userDraft.update((draft) => ({ ...draft, [field]: value }));
    this.clearFieldError(field);
  }

  setCreateUserRole(value: string) {
    this.clearFieldError('role');
    if (value === '') {
      this.userDraft.update((draft) => ({ ...draft, role: '', branchId: undefined }));
      this.clearUserBranches();
      return;
    }
    if (!isCreatableUserRole(value)) return;
    const storeId = this.userDraft().storeId;
    this.userDraft.update((draft) => ({ ...draft, role: value, branchId: undefined }));
    this.clearUserBranches();
    if (this.requiresBranch(value) && storeId != null) this.loadUserBranches(storeId);
  }

  requiresBranch(role = this.userDraft().role) {
    return role === 'ROLE_BRANCH_MANAGER' || role === 'ROLE_BRANCH_CASHIER';
  }

  setCreateUserStore(value: string) {
    this.clearFieldError('storeId');
    this.clearFieldError('branchId');
    const storeId = Number(value);
    if (!this.creatableStores().some((store) => store.id === storeId)) {
      this.userDraft.update((draft) => ({ ...draft, storeId: undefined, branchId: undefined }));
      this.clearUserBranches();
      return;
    }

    this.userDraft.update((draft) => ({ ...draft, storeId, branchId: undefined }));
    if (this.requiresBranch()) this.loadUserBranches(storeId);
    else this.clearUserBranches();
  }

  loadUserBranches(storeId: number) {
    const request = ++this.userBranchesRequest;
    this.userBranches.set([]);
    this.userBranchesLoading.set(true);
    this.userBranchesError.set('');
    this.api
      .getBranches(storeId)
      .pipe(
        finalize(() => {
          if (request === this.userBranchesRequest) this.userBranchesLoading.set(false);
        }),
      )
      .subscribe({
        next: (branches) => {
          if (request === this.userBranchesRequest) this.userBranches.set(branches);
        },
        error: (error: unknown) => {
          if (request === this.userBranchesRequest) {
            this.userBranchesError.set(
              apiErrorMessage(error, 'Unable to load branches for this store.'),
            );
          }
        },
      });
  }

  private clearUserBranches() {
    this.userBranchesRequest++;
    this.userBranches.set([]);
    this.userBranchesLoading.set(false);
    this.userBranchesError.set('');
  }

  setCreateUserBranch(value: string) {
    this.clearFieldError('branchId');
    const branchId = Number(value);
    if (!this.userBranches().some((branch) => branch.id === branchId)) {
      this.userDraft.update((draft) => ({ ...draft, branchId: undefined }));
      return;
    }
    this.userDraft.update((draft) => ({ ...draft, branchId }));
  }

  createUser(event: Event) {
    event.preventDefault();
    const draft = this.userDraft();
    if (!draft.role) {
      this.fieldErrors.set({ role: 'Select a role.' });
      this.actionError.set('');
      return;
    }
    const store = this.userStores().find((item) => item.id === draft.storeId);
    if (
      !draft.fullName.trim() ||
      !draft.email.trim() ||
      !draft.password.trim() ||
      draft.password.length < 8 ||
      !store ||
      (this.requiresBranch(draft.role) &&
        !this.userBranches().some((branch) => branch.id === draft.branchId))
    ) {
      this.fieldErrors.set({
        ...(!draft.fullName.trim() ? { fullName: 'Full name is required.' } : {}),
        ...(!draft.email.trim() ? { email: 'Email is required.' } : {}),
        ...(!draft.password.trim()
          ? { password: 'Password is required.' }
          : draft.password.length < 8
            ? { password: 'Enter at least 8 characters.' }
            : {}),
        ...(!store ? { storeId: 'Select a store.' } : {}),
        ...(this.requiresBranch(draft.role) &&
        !this.userBranches().some((branch) => branch.id === draft.branchId)
          ? { branchId: 'Select a branch.' }
          : {}),
      });
      this.actionError.set('');
      return;
    }

    const request: AdminUserCreateRequest = {
      fullName: draft.fullName.trim(),
      email: draft.email.trim(),
      password: draft.password,
      role: draft.role,
      phone: draft.phone?.trim() || undefined,
      storeId: draft.storeId,
      branchId: draft.branchId,
    };

    this.runAction('create-user');
    this.api.createUser(request).subscribe({
      next: () => {
        this.showUserForm.set(false);
        this.clearUserBranches();
        this.userDraft.set({
          fullName: '',
          email: '',
          password: '',
          role: '',
        });
        this.api
          .getUsers({ query: this.userQuery(), role: this.userRole(), status: this.userStatus() })
          .subscribe({
            next: (users) => {
              this.users.set(users);
              this.actionSuccess('User created successfully.');
            },
            error: (error: unknown) =>
              this.actionFailure('User created, but the user list could not be refreshed.', error),
          });
      },
      error: (error: unknown) =>
        this.actionFailure('Unable to create the user. Check the details and try again.', error, [
          'fullName',
          'email',
          'password',
          'phone',
          'role',
          'storeId',
          'branchId',
        ]),
    });
  }

  updateUserStatus(user: AdminUser) {
    const status: AccountStatus = user.status === 'ACTIVE' ? 'DISABLED' : 'ACTIVE';
    if (status === 'DISABLED' && !this.confirm(`Deactivate ${user.email}?`)) return;
    this.runAction(`user:${user.id}`);
    this.api.updateUserStatus(user.id, status).subscribe({
      next: (updated) => {
        this.users.update((items) =>
          items.map((item) => (item.id === updated.id ? updated : item)),
        );
        this.actionSuccess(`Account status updated for ${updated.email}.`);
      },
      error: (error: unknown) =>
        this.actionFailure(`Unable to update the account for ${user.email}.`, error),
    });
  }

  loadSupportReports() {
    this.startLoading();
    this.supportReports.set([]);
    this.api
      .getSupportReports(this.supportStatus())
      .pipe(finalize(() => this.loading.set(false)))
      .subscribe({
        next: (reports) => this.supportReports.set(reports),
        error: (error: unknown) =>
          this.error.set(apiErrorMessage(error, 'Unable to load support reports. Try again.')),
      });
  }

  setSupportStatus(value: string) {
    this.supportStatus.set(SUPPORT_STATUSES.find((status) => status === value) ?? '');
  }

  setSupportReportStatus(report: SupportReport, value: string) {
    const status = SUPPORT_STATUSES.find((candidate) => candidate === value);
    if (status) this.updateSupportStatus(report, status);
  }

  updateSupportStatus(report: SupportReport, status: SupportReportStatus) {
    this.runAction(`support:${report.id}`);
    this.api.updateSupportReportStatus(report.id, status).subscribe({
      next: (updated) => {
        this.supportReports.update((items) =>
          items.map((item) => (item.id === updated.id ? updated : item)),
        );
        this.actionSuccess(`Support report #${updated.id} updated.`);
      },
      error: (error: unknown) =>
        this.actionFailure(`Unable to update support report #${report.id}.`, error),
    });
  }

  loadAuditLogs() {
    this.startLoading();
    this.auditLogs.set([]);
    this.api
      .getAuditLogs()
      .pipe(finalize(() => this.loading.set(false)))
      .subscribe({
        next: (logs) => this.auditLogs.set(logs),
        error: (error: unknown) =>
          this.error.set(apiErrorMessage(error, 'Unable to load audit logs. Try again.')),
      });
  }

  loadSettings() {
    this.startLoading();
    this.settings.set([]);
    this.settingDrafts.set({});
    this.api
      .getSettings()
      .pipe(finalize(() => this.loading.set(false)))
      .subscribe({
        next: (settings) => {
          this.settings.set(settings);
          this.settingDrafts.set(
            Object.fromEntries(settings.map((setting) => [setting.key, setting.value])),
          );
        },
        error: (error: unknown) =>
          this.error.set(apiErrorMessage(error, 'Unable to load system settings. Try again.')),
      });
  }

  setSettingDraft(key: string, value: string) {
    this.settingDrafts.update((drafts) => ({ ...drafts, [key]: value }));
  }

  settingValue(setting: SystemSetting) {
    return this.settingDrafts()[setting.key] ?? setting.value;
  }

  settingChanged(setting: SystemSetting) {
    return this.settingValue(setting) !== setting.value;
  }

  updateSetting(setting: SystemSetting) {
    const value = this.settingDrafts()[setting.key] ?? setting.value;
    if (value === setting.value) return;
    this.runAction(`setting:${setting.key}`);
    this.api.updateSetting(setting.key, value).subscribe({
      next: (updated) => {
        this.settings.update((items) =>
          items.map((item) => (item.key === updated.key ? updated : item)),
        );
        this.setSettingDraft(updated.key, updated.value);
        this.actionSuccess(`Setting "${updated.key}" updated.`);
      },
      error: (error: unknown) =>
        this.actionFailure(`Unable to update setting "${setting.key}".`, error),
    });
  }

  entries(values: Record<string, number> | null | undefined) {
    return Object.entries(values ?? {}).map(([label, count]) => ({ label, count }));
  }

  timeInput(value: string | null | undefined): string {
    return value?.slice(0, 5) ?? '';
  }

  label(value: string) {
    return value
      .replace(/^ROLE_/, '')
      .replaceAll('_', ' ')
      .toLowerCase()
      .replace(/\b\w/g, (letter) => letter.toUpperCase());
  }

  currentRoleLabel() {
    const role = this.auth.user()?.role;
    return role ? this.label(role) : '—';
  }

  statusClass(status: string) {
    switch (status) {
      case 'ACTIVE':
      case 'RESOLVED':
        return 'status-active';
      case 'PENDING':
      case 'OPEN':
      case 'IN_PROGRESS':
        return 'status-pending';
      case 'BLOCKED':
      case 'DISABLED':
      case 'REJECTED':
        return 'status-blocked';
      default:
        return '';
    }
  }

  isSelf(user: AdminUser) {
    return user.id === this.auth.user()?.id;
  }

  private startLoading() {
    this.loading.set(true);
    this.error.set('');
    this.actionError.set('');
    this.notice.set('');
  }

  private runAction(key: string) {
    this.actionBusy.set(key);
    this.actionError.set('');
    this.notice.set('');
  }

  private actionSuccess(message: string) {
    this.actionBusy.set('');
    this.actionError.set('');
    this.notice.set(message);
  }

  private actionFailure(message: string, error?: unknown, fields: string[] = []) {
    this.actionBusy.set('');
    if (error) {
      const errors = apiValidationErrors(error);
      if (errors && fields.length) {
        const mapped = Object.fromEntries(
          Object.entries(errors).filter(([field]) => fields.includes(field)),
        );
        this.fieldErrors.set(mapped);
        if (
          Object.keys(errors).length &&
          Object.keys(mapped).length === Object.keys(errors).length
        ) {
          this.actionError.set('');
          return;
        }
      }
      this.actionError.set(apiErrorMessage(error, message));
      return;
    }
    this.actionError.set(message);
  }

  fieldError(field: string): string | null {
    return this.fieldErrors()[field] ?? null;
  }

  private clearFieldError(field: string) {
    this.fieldErrors.update((errors) => {
      if (!(field in errors)) return errors;
      const updated = { ...errors };
      delete updated[field];
      return updated;
    });
  }

  private confirm(message: string) {
    return this.document.defaultView?.confirm(message) ?? false;
  }
}
