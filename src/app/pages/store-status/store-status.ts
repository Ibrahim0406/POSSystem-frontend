import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { AuthService } from '../../core/auth.service';
import { TranslatePipe } from '../../core/translate.pipe';

@Component({
  selector: 'app-store-status',
  imports: [TranslatePipe],
  template: `
    <main class="status-page">
      @if (auth.storeStatus() === 'PENDING') {
        <h1>{{ 'Store pending approval' | t }}</h1>
        <p>
          {{
            'Your store has been received and is awaiting platform administrator approval. POS features will be available after approval.'
              | t
          }}
        </p>
      } @else {
        @if (auth.storeStatus() === 'SUSPENDED') {
          <h1>{{ 'Prodavnica je suspendovana' | t }}</h1>
          <p>
            {{
              'POS funkcije trenutno nisu dostupne za ovu prodavnicu. Obratite se administratoru platforme za dodatne informacije.'
                | t
            }}
          </p>
        } @else {
          <h1>{{ 'Prodavnica je blokirana' | t }}</h1>
          <p>
            {{
              'Pristup POS funkcijama za ovu prodavnicu je blokiran. Obratite se administratoru platforme za dodatne informacije.'
                | t
            }}
          </p>
        }
      }
      <button type="button" (click)="auth.logout()">{{ 'Odjavi se' | t }}</button>
    </main>
  `,
  styles: `
    .status-page {
      min-height: 100vh;
      display: grid;
      align-content: center;
      justify-items: center;
      gap: 12px;
      padding: 24px;
      text-align: center;
    }

    p {
      max-width: 560px;
      line-height: 1.6;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StoreStatusPage {
  readonly auth = inject(AuthService);
}
