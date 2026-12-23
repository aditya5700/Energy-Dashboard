import { Component, OnInit, ViewChild, ElementRef, Inject } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { PLATFORM_ID } from '@angular/core';
import { ApiService } from '../../services/api.service';
import { MinmaxCardsComponent } from '../../components/minmax-cards/minmax-cards.component';
import { OverviewCardsComponent } from '../../components/overview-cards/overview-cards.component';
import { GraphSectionComponent } from '../../components/graph-section/graph-section.component';
import { StatsCardsComponent } from '../../components/stats-cards/stats-cards.component';
import { MonthSelectionDropdownComponent } from '../../components/month-selection-dropdown/month-selection-dropdown.component';
import { FormsModule } from '@angular/forms';
import Chart from 'chart.js/auto';

@Component({
  selector: 'app-dashboard',
  templateUrl: './dashboard.component.html',
  styleUrls: ['./dashboard.component.css'], // Changed from .scss to .css
  standalone: true,
  imports: [
    MinmaxCardsComponent,
    OverviewCardsComponent,
    GraphSectionComponent,
    StatsCardsComponent,
    MonthSelectionDropdownComponent,
    FormsModule
  ]
})
export class DashboardComponent implements OnInit {
  @ViewChild('energyChart', { static: true }) energyChart!: ElementRef<HTMLCanvasElement>;
  monthLabels: string[] = [];
  generation: number[] = [];
  consumption: number[] = [];
  selectedPeriod: 'month' | 'week' | 'year' = 'week';
  totalGeneration: number = 0;
  totalConsumption: number = 0;
  alerts: number = 0;

  constructor(private api: ApiService, @Inject(PLATFORM_ID) private platformId: Object) {}

  ngOnInit() {
    this.loadData();
  }

  onPeriodChange() {
    this.loadData();
  }

  onPeriodChangeDropdown(period: 'month' | 'week' | 'year') {
    this.selectedPeriod = period;
    this.loadData();
  }

  loadData() {
    if (this.selectedPeriod === 'month') {
      this.api.getMonthData(1).subscribe((data: any) => {
        this.monthLabels = data.map((d: any) => d.date);
        this.consumption = data.map((d: any) => d.consumption_kwh);
        this.generation = data.map((d: any) => d.generation_kwh ?? 0);
        this.totalGeneration = this.generation.reduce((a, b) => a + b, 0);
        this.totalConsumption = this.consumption.reduce((a, b) => a + b, 0);
        this.alerts = data.filter((d: any) => d.alert === true).length;
        this.renderChart();
      });
    } else if (this.selectedPeriod === 'week') {
      this.api.getWeekData(1).subscribe((data: any) => {
        this.monthLabels = data.map((d: any) => d.date);
        this.consumption = data.map((d: any) => d.consumption_kwh);
        this.generation = data.map((d: any) => d.generation_kwh ?? 0);
        this.totalGeneration = this.generation.reduce((a, b) => a + b, 0);
        this.totalConsumption = this.consumption.reduce((a, b) => a + b, 0);
        this.alerts = data.filter((d: any) => d.alert === true).length;
        this.renderChart();
      });
    } else if (this.selectedPeriod === 'year') {
      this.api.getYearData(1).subscribe((data: any) => {
        this.monthLabels = data.map((d: any) => d.date);
        this.consumption = data.map((d: any) => d.consumption_kwh);
        this.generation = data.map((d: any) => d.generation_kwh ?? 0);
        this.totalGeneration = this.generation.reduce((a, b) => a + b, 0);
        this.totalConsumption = this.consumption.reduce((a, b) => a + b, 0);
        this.alerts = data.filter((d: any) => d.alert === true).length;
        this.renderChart();
      });
    }
  }

  renderChart() {
    if (isPlatformBrowser(this.platformId)) {
      const ctx = this.energyChart.nativeElement.getContext('2d');
      if (ctx) {
        new Chart(ctx, {
          type: 'line',
          data: {
            labels: this.monthLabels,
            datasets: [
              {
                label: 'Generation',
                data: this.generation,
                borderColor: '#F4B400',
                fill: false,
                tension: 0.3
              },
              {
                label: 'Consumption',
                data: this.consumption,
                borderColor: '#1E88E5',
                fill: false,
                tension: 0.3
              }
            ]
          },
          options: { responsive: true }
        });
      } else {
        console.error('Failed to get canvas context for Chart.js');
      }
    }
  }
}
