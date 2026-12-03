import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { throwError } from 'rxjs';
import { AuthService } from '../../core/auth.service';
import { Signup } from './signup';

describe('Signup', () => {
  it('validates required fields, email format, and the backend password minimum before sending', async () => {
    const signup = vi.fn();
    await TestBed.configureTestingModule({
      imports: [Signup],
      providers: [provideRouter([]), { provide: AuthService, useValue: { signup } }],
    }).compileComponents();
    const fixture = TestBed.createComponent(Signup);
    const component = fixture.componentInstance;

    component.form.patchValue({
      ownerEmail: 'not-an-email',
      ownerPassword: 'short',
      storeBrand: '   ',
    });
    component.submit();

    expect(signup).not.toHaveBeenCalled();
    expect(component.fieldError('ownerEmail')).toBe('Enter a valid email address.');
    expect(component.fieldError('ownerPassword')).toBe('Enter at least 8 characters.');
    expect(component.fieldError('storeBrand')).toBe('This field is required.');
  });

  it('shows backend validation errors alongside their matching fields', async () => {
    const signup = vi.fn(() =>
      throwError(
        () =>
          new HttpErrorResponse({
            status: 400,
            error: {
              title: 'Bad Request',
              detail: 'Request validation failed',
              status: 400,
              errors: { storeBrand: 'must not be blank' },
            },
          }),
      ),
    );
    await TestBed.configureTestingModule({
      imports: [Signup],
      providers: [provideRouter([]), { provide: AuthService, useValue: { signup } }],
    }).compileComponents();
    const fixture = TestBed.createComponent(Signup);
    const component = fixture.componentInstance;
    fixture.detectChanges();
    component.form.setValue({
      ownerFullName: 'Alex Morgan',
      ownerEmail: 'alex@example.com',
      ownerPassword: 'valid-password',
      ownerPhone: '5551234',
      storeBrand: 'Store',
      storeDescription: 'Description',
      storeType: 'Retail',
      contact: {
        address: '1 Main Street',
        phone: '5551234',
        email: 'store@example.com',
      },
    });

    component.submit();
    fixture.detectChanges();

    expect(signup).toHaveBeenCalledOnce();
    expect(component.fieldError('storeBrand')).toBe('must not be blank');
    expect(component.error()).toBe('');
    expect(
      (fixture.nativeElement as HTMLElement).querySelector('#store-brand-error')?.textContent,
    ).toContain('must not be blank');
  });
});
