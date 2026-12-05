import { TestBed } from '@angular/core/testing';
import { LanguageService } from './language.service';

describe('LanguageService', () => {
  let language: LanguageService;

  beforeEach(() => {
    localStorage.removeItem('pos-language');
    TestBed.configureTestingModule({});
  });

  afterEach(() => {
    localStorage.removeItem('pos-language');
  });

  it('defaults to English', () => {
    language = TestBed.inject(LanguageService);

    expect(language.language()).toBe('en');
    expect(document.documentElement.lang).toBe('en');
  });

  it('translates text and remembers the selected language', () => {
    language = TestBed.inject(LanguageService);
    language.setLanguage('bs');

    expect(language.translate('Admin console')).toBe('Administratorska konzola');
    expect(language.translate('Dashboard')).toBe('Kontrolna tabla');
    expect(language.translate('Stores')).toBe('Prodavnice');
    expect(language.translate('Support reports')).toBe('Prijave podršci');
    expect(language.translate('Audit log')).toBe('Evidencija aktivnosti');
    expect(language.translate('System settings')).toBe('Postavke sistema');
    expect(document.documentElement.lang).toBe('bs');
    expect(localStorage.getItem('pos-language')).toBe('bs');
  });

  it('restores the saved language and translates known Bosnian text to English', () => {
    localStorage.setItem('pos-language', 'bs');
    language = TestBed.inject(LanguageService);

    expect(language.language()).toBe('bs');
    language.setLanguage('en');

    expect(language.language()).toBe('en');
    expect(language.translate('Administratorska konzola')).toBe('Admin console');
    expect(language.translate('Kontrolna tabla')).toBe('Dashboard');
    expect(language.translate('Prodavnice')).toBe('Stores');
    expect(language.translate('Prijave podršci')).toBe('Support reports');
    expect(language.translate('Evidencija aktivnosti')).toBe('Audit log');
    expect(language.translate('Postavke sistema')).toBe('System settings');
    expect(localStorage.getItem('pos-language')).toBe('en');
  });
});
