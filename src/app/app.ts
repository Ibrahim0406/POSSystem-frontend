import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { HlmButton } from '@spartan-ng/helm/button';
import { AuthService } from './core/auth.service';
import { HlmDropdownMenu } from '@spartan-ng/helm/dropdown-menu/src/lib/hlm-dropdown-menu';
import { HlmDropdownMenuItem } from '@spartan-ng/helm/dropdown-menu/src/lib/hlm-dropdown-menu-item';
import { HlmDropdownMenuLabel } from '@spartan-ng/helm/dropdown-menu/src/lib/hlm-dropdown-menu-label';
import { HlmDropdownMenuSeparator } from '@spartan-ng/helm/dropdown-menu/src/lib/hlm-dropdown-menu-separator';
import { HlmDropdownMenuTrigger } from '@spartan-ng/helm/dropdown-menu/src/lib/hlm-dropdown-menu-trigger';
import { LanguageService, AppLanguage } from './core/language.service';
import { TranslatePipe } from './core/translate.pipe';

@Component({
  selector: 'app-root',
  imports: [
    RouterOutlet,
    RouterLink,
    RouterLinkActive,
    HlmButton,
    HlmDropdownMenu,
    HlmDropdownMenuItem,
    HlmDropdownMenuLabel,
    HlmDropdownMenuSeparator,
    HlmDropdownMenuTrigger,
    TranslatePipe,
  ],
  templateUrl: './app.html',
  styleUrl: './app.css',
})
export class App {
  auth = inject(AuthService);
  readonly language = inject(LanguageService);
  canViewBranchOrders = this.auth.canViewBranchOrders;
  canViewShiftSummary = this.auth.canViewShiftSummary;
  canRefund = this.auth.canRefund;
  canAccessCustomers = this.auth.canAccessCustomers;
  isAdmin = this.auth.isAdmin;
  canOpenStoreDashboard = computed(
    () =>
      this.auth.role() === 'STORE_ADMIN' ||
      (this.auth.role() === 'STORE_MANAGER' && this.auth.user()?.storeId != null) ||
      (this.auth.role() === 'BRANCH_MANAGER' && this.auth.user()?.branchId != null),
  );
  protected readonly title = signal('POSSystem-frontend');

  setLanguage(language: AppLanguage): void {
    this.language.setLanguage(language);
  }
}
