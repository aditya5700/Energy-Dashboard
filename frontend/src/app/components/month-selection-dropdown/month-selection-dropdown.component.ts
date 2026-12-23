import { Component, Input, Output, EventEmitter } from '@angular/core';
import { CommonModule } from '@angular/common';

export type PeriodType = 'week' | 'month' | 'year';

@Component({
  selector: 'app-month-selection-dropdown',
  templateUrl: './month-selection-dropdown.component.html',
  styleUrls: ['./month-selection-dropdown.component.css'],
  standalone: true,
  imports: [CommonModule]
})
export class MonthSelectionDropdownComponent {
  @Input() value: PeriodType = 'week';
  @Output() valueChange = new EventEmitter<PeriodType>();
  dropdownOpen = false;
  options: { label: string; value: PeriodType }[] = [
    { label: 'Current Week', value: 'week' },
    { label: 'Current Month', value: 'month' },
    { label: 'Current Year', value: 'year' }
  ];

  get selectedLabel() {
    return this.options.find(o => o.value === this.value)?.label || '';
  }

  toggleDropdown() {
    this.dropdownOpen = !this.dropdownOpen;
  }

  select(val: PeriodType) {
    this.value = val;
    this.valueChange.emit(val);
    this.dropdownOpen = false;
  }
}
