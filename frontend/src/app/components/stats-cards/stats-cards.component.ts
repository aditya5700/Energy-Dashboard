import { Component, Input } from '@angular/core';
@Component({
  selector: 'app-stats-cards',
  template: `
    <div class="card">
      <h3>Export to Grid</h3>
      <div class="value" style="color:#1E88E5;font-weight:600;">120 kWh</div>
    </div>
    <div class="card">
      <h3>Alerts</h3>
      <div class="value" style="color:#E53935;font-weight:600;">1</div>
    </div>
  `
})
export class StatsCardsComponent {
  @Input() period: string = 'month';
}
