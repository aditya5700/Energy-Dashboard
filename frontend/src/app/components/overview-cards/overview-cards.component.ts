import { Component, Input } from '@angular/core';
@Component({
  selector: 'app-overview-cards',
  templateUrl: './overview-cards.component.html',
  styleUrls: ['./overview-cards.component.css'],
  standalone: true
})
export class OverviewCardsComponent {
  @Input() period: string = 'month';
  @Input() generation: number = 0;
  @Input() consumption: number = 0;
  @Input() alerts: number = 0;
}
