import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { AuthService } from '../../core/auth.service';
import { ConfirmEmail } from './confirm-email';

describe('ConfirmEmail', () => {
  it('reads the token from the query string and confirms it without creating a session', async () => {
    const confirmEmail = vi.fn().mockReturnValue(of({ message: 'Email confirmed.' }));
    await TestBed.configureTestingModule({
      imports: [ConfirmEmail],
      providers: [
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { queryParamMap: { get: () => 'confirmation-token' } } },
        },
        { provide: AuthService, useValue: { confirmEmail, resendConfirmation: vi.fn() } },
      ],
    }).compileComponents();
    const fixture = TestBed.createComponent(ConfirmEmail);

    fixture.detectChanges();

    expect(confirmEmail).toHaveBeenCalledWith('confirmation-token');
    expect(fixture.componentInstance.state()).toBe('success');
  });
});
