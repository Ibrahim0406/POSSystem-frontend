import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { AuthService } from '../../core/auth.service';
import { ResetPassword } from './reset-password';

describe('ResetPassword', () => {
  it('requires matching passwords of at least eight characters before calling the API', async () => {
    const confirmPasswordReset = vi.fn().mockReturnValue(of({ message: 'Password updated.' }));
    await TestBed.configureTestingModule({
      imports: [ResetPassword],
      providers: [
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { queryParamMap: { get: () => 'reset-token' } } },
        },
        { provide: AuthService, useValue: { confirmPasswordReset } },
      ],
    }).compileComponents();
    const fixture = TestBed.createComponent(ResetPassword);
    const component = fixture.componentInstance;

    component.form.setValue({ newPassword: 'short', confirmPassword: 'different' });
    expect(component.form.invalid).toBe(true);
    component.submit();
    expect(confirmPasswordReset).not.toHaveBeenCalled();

    component.form.setValue({
      newPassword: 'valid-password',
      confirmPassword: 'valid-password',
    });
    expect(component.form.valid).toBe(true);
    component.submit();
    expect(confirmPasswordReset).toHaveBeenCalledWith('reset-token', 'valid-password');
    expect(component.success()).toBe(true);
  });
});
