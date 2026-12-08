import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { AuthService } from '../../core/auth.service';
import { ShiftReport } from '../../core/models';
import { ShiftReportService } from '../../core/shift-report.service';
import { ShiftSummary } from './shift-summary';

describe('ShiftSummary', () => {
  it('allows a cashier to start when no current report exists even if the current endpoint errors', async () => {
    const api = {
      getCurrent: vi.fn(() => throwError(() => new HttpErrorResponse({ status: 500 }))),
      getByCashier: vi.fn(() => of([])),
      start: vi.fn(() => of({})),
      getCurrentBranchActive: vi.fn(() => of([])),
    };

    TestBed.configureTestingModule({
      imports: [ShiftSummary],
      providers: [
        {
          provide: AuthService,
          useValue: {
            role: () => 'BRANCH_CASHIER',
            user: () => ({ id: 5, fullName: 'New Cashier' }),
            scopeKey: () => '5:ROLE_BRANCH_CASHIER:2:7:ACTIVE',
          },
        },
        { provide: ShiftReportService, useValue: api },
      ],
    });

    const fixture = TestBed.createComponent(ShiftSummary);
    fixture.detectChanges();
    await fixture.whenStable();

    expect(fixture.componentInstance.canStartShift()).toBe(true);
    const rootElement = fixture.nativeElement as HTMLElement;
    expect(
      Array.from(rootElement.querySelectorAll('button')).some((button) =>
        button.textContent?.includes('Start shift'),
      ),
    ).toBe(true);
  });

  it('lets a cashier start their first shift when no reports exist', async () => {
    const activeReport: ShiftReport = {
      id: 21,
      shiftStart: '2026-11-25T13:00:00Z',
      shiftEnd: null,
      totalSales: 0,
      totalRefunds: 0,
      netSales: 0,
      totalOrders: 0,
    };
    const api = {
      getCurrent: vi.fn(() => throwError(() => new HttpErrorResponse({ status: 404 }))),
      getByCashier: vi.fn(() => throwError(() => new HttpErrorResponse({ status: 404 }))),
      start: vi.fn(() => of(activeReport)),
      getCurrentBranchActive: vi.fn(() => of([])),
    };

    TestBed.configureTestingModule({
      imports: [ShiftSummary],
      providers: [
        {
          provide: AuthService,
          useValue: {
            role: () => 'BRANCH_CASHIER',
            user: () => ({ id: 5, fullName: 'New Cashier' }),
            scopeKey: () => '5:ROLE_BRANCH_CASHIER:2:7:ACTIVE',
          },
        },
        { provide: ShiftReportService, useValue: api },
      ],
    });

    const fixture = TestBed.createComponent(ShiftSummary);
    fixture.detectChanges();
    await fixture.whenStable();

    expect(fixture.componentInstance.canStartShift()).toBe(true);
    const rootElement = fixture.nativeElement as HTMLElement;
    const startButton = Array.from(rootElement.querySelectorAll('button')).find((button) =>
      button.textContent?.includes('Start shift'),
    );
    expect(startButton).toBeDefined();

    startButton?.click();
    expect(api.start).toHaveBeenCalledOnce();
  });

  it('reloads shift status after ending a shift', async () => {
    const activeReport: ShiftReport = {
      id: 21,
      shiftStart: '2026-11-25T13:00:00Z',
      shiftEnd: null,
      totalSales: 0,
      totalRefunds: 0,
      netSales: 0,
      totalOrders: 0,
    };
    const endedReport = { ...activeReport, shiftEnd: '2026-11-25T18:00:00Z' };
    const api = {
      getCurrent: vi.fn(() => of(activeReport)),
      getByCashier: vi.fn(() => of([activeReport])),
      endCurrent: vi.fn(() => of(endedReport)),
      start: vi.fn(() => of(activeReport)),
      getCurrentBranchActive: vi.fn(() => of([])),
    };
    vi.spyOn(window, 'confirm').mockReturnValue(true);

    TestBed.configureTestingModule({
      imports: [ShiftSummary],
      providers: [
        {
          provide: AuthService,
          useValue: {
            role: () => 'BRANCH_CASHIER',
            user: () => ({ id: 5, fullName: 'Cashier' }),
            scopeKey: () => '5:ROLE_BRANCH_CASHIER:2:7:ACTIVE',
          },
        },
        { provide: ShiftReportService, useValue: api },
      ],
    });

    const fixture = TestBed.createComponent(ShiftSummary);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.componentInstance.endShift();
    fixture.detectChanges();

    expect(api.endCurrent).toHaveBeenCalledOnce();
    expect(api.getCurrent).toHaveBeenCalledOnce();
    expect(fixture.componentInstance.report()?.shiftEnd).toBe(endedReport.shiftEnd);
    expect(fixture.componentInstance.shiftStatus()).toBe('Shift completed');
    expect(fixture.componentInstance.canStartShift()).toBe(true);
    expect(
      Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('button')).some(
        (button) => button.textContent?.includes('Start shift'),
      ),
    ).toBe(true);

    fixture.componentInstance.startShift();
    fixture.detectChanges();

    expect(api.start).not.toHaveBeenCalled();
    expect(fixture.componentInstance.actionError()).toBe(
      'You cannot start a new shift after ending a shift.',
    );
  });

  it('lets a Branch Manager start their own first shift', async () => {
    const activeReport: ShiftReport = {
      id: 32,
      shiftStart: '2026-11-25T13:00:00Z',
      shiftEnd: null,
      totalSales: 0,
      totalRefunds: 0,
      netSales: 0,
      totalOrders: 0,
    };
    const api = {
      getCurrent: vi.fn(() => throwError(() => new HttpErrorResponse({ status: 404 }))),
      getByCashier: vi.fn(() => of([])),
      start: vi.fn(() => of(activeReport)),
      getCurrentBranchActive: vi.fn(() => of([])),
    };

    TestBed.configureTestingModule({
      imports: [ShiftSummary],
      providers: [
        {
          provide: AuthService,
          useValue: {
            role: () => 'BRANCH_MANAGER',
            user: () => ({ id: 6, fullName: 'Branch Manager', branchId: 7 }),
            scopeKey: () => '6:ROLE_BRANCH_MANAGER:2:7:ACTIVE',
          },
        },
        { provide: ShiftReportService, useValue: api },
      ],
    });

    const fixture = TestBed.createComponent(ShiftSummary);
    fixture.detectChanges();
    await fixture.whenStable();

    expect(fixture.componentInstance.canStartShift()).toBe(true);
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Your shift');
    const startButton = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll('button'),
    ).find((button) => button.textContent?.includes('Start shift'));
    expect(startButton).toBeDefined();

    startButton?.click();
    expect(api.start).toHaveBeenCalledOnce();
  });

  it('lets a Branch Manager end their own active shift', async () => {
    const activeReport: ShiftReport = {
      id: 33,
      shiftStart: '2026-11-25T13:00:00Z',
      shiftEnd: null,
      totalSales: 0,
      totalRefunds: 0,
      netSales: 0,
      totalOrders: 0,
    };
    const endedReport = { ...activeReport, shiftEnd: '2026-11-25T18:00:00Z' };
    const api = {
      getCurrent: vi.fn(() => of(activeReport)),
      getByCashier: vi.fn(() => of([activeReport])),
      endCurrent: vi.fn(() => of(endedReport)),
      getCurrentBranchActive: vi.fn(() => of([])),
    };
    vi.spyOn(window, 'confirm').mockReturnValue(true);

    TestBed.configureTestingModule({
      imports: [ShiftSummary],
      providers: [
        {
          provide: AuthService,
          useValue: {
            role: () => 'BRANCH_MANAGER',
            user: () => ({ id: 6, fullName: 'Branch Manager', branchId: 7 }),
            scopeKey: () => '6:ROLE_BRANCH_MANAGER:2:7:ACTIVE',
          },
        },
        { provide: ShiftReportService, useValue: api },
      ],
    });

    const fixture = TestBed.createComponent(ShiftSummary);
    fixture.detectChanges();
    await fixture.whenStable();

    const endButton = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll('button'),
    ).find((button) => button.textContent?.includes('End shift'));
    expect(endButton).toBeDefined();

    endButton?.click();
    expect(api.endCurrent).toHaveBeenCalledOnce();
    expect(fixture.componentInstance.report()?.shiftEnd).toBe(endedReport.shiftEnd);
  });
});
