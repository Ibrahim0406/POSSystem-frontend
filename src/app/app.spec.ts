import { TestBed } from '@angular/core/testing';
import { App } from './app';

describe('App', () => {
  beforeEach(async () => {
    localStorage.removeItem('pos-language');
    await TestBed.configureTestingModule({
      imports: [App],
    }).compileComponents();
  });

  afterEach(() => {
    localStorage.removeItem('pos-language');
  });

  it('should create the app', () => {
    const fixture = TestBed.createComponent(App);
    const app = fixture.componentInstance;
    expect(app).toBeTruthy();
  });

  it('allows changing the application language', async () => {
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    await fixture.whenStable();
    const compiled = fixture.nativeElement as HTMLElement;
    const bosnianButton = Array.from(compiled.querySelectorAll('button')).find(
      (button) => button.textContent?.trim() === 'Bosanski',
    );

    expect(bosnianButton).toBeTruthy();
    bosnianButton?.click();
    fixture.detectChanges();

    expect(localStorage.getItem('pos-language')).toBe('bs');
    expect(compiled.querySelector('[role="group"]')?.getAttribute('aria-label')).toBe('Jezik');
  });
});
