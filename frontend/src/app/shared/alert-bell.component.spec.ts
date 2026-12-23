import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { AlertBellComponent } from './alert-bell.component';

const events = {
  unreadCount: 3,
  events: [
    { id: 1, siteId: 1, siteName: 'Mumbai', date: '2026-12-20', consumptionKwh: 27.4, thresholdKwh: 21, excessKwh: 6.4, severity: 'warning', createdAt: '2026-12-21T00:00:00Z' },
  ],
};

describe('AlertBellComponent', () => {
  function setup() {
    TestBed.configureTestingModule({ providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()] });
    const backend = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(AlertBellComponent);
    fixture.detectChanges();
    backend.expectOne('/api/alerts/events').flush(events);
    fixture.detectChanges();
    return { fixture, backend, el: fixture.nativeElement as HTMLElement };
  }

  it('shows the unread count on the bell', () => {
    const { el } = setup();
    expect(el.querySelector('.badge')?.textContent?.trim()).toBe('3');
  });

  it('opens a modal with the alert details and marks them seen', () => {
    const { fixture, backend, el } = setup();
    (el.querySelector('.bell') as HTMLButtonElement).click();
    fixture.detectChanges();

    backend.expectOne('/api/alerts/events/seen').flush(null);
    const text = el.querySelector('[role="dialog"]')?.textContent ?? '';
    expect(text).toContain('Mumbai');
    expect(text).toContain('27.4 kWh against a 21 kWh threshold');
    // The red unread badge turns into a grey total: the number stays visible after the alerts are seen.
    expect(el.querySelector('.badge:not(.seen)')).toBeNull();
    expect(el.querySelector('.badge.seen')?.textContent?.trim()).toBe('1');
  });
});
