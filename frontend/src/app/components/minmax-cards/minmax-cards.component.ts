import { Component, Input } from '@angular/core';
@Component({
  selector: 'app-minmax-cards',
  template: `<div>Min/Max Cards</div>`
})
export class MinmaxCardsComponent {
  @Input() period: string = 'month';
}
