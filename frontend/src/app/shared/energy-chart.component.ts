import { Component, ElementRef, OnDestroy, effect, input, viewChild } from '@angular/core';
import { Chart } from 'chart.js/auto';
import { EnergyPoint } from '../core/models';

/** Line chart of consumption, generation and export. Updates the same Chart instance instead of recreating it. */
@Component({
  selector: 'app-energy-chart',
  template: `
    <div class="box">
      <canvas #canvas role="img" [attr.aria-label]="ariaLabel()"></canvas>
    </div>
  `,
  styles: `.box { position: relative; height: 340px; }`,
})
export class EnergyChartComponent implements OnDestroy {
  readonly series = input.required<EnergyPoint[]>();
  readonly granularity = input<'day' | 'month'>('day');

  private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');
  private chart?: Chart;

  /** Text for screen readers, since a canvas has no readable content. */
  protected ariaLabel = () => `Line chart of consumption, generation and export by ${this.granularity()}.`;

  /**
   * The effect re-runs whenever `series` or `granularity` change. The first run creates the chart;
   * later runs swap the data in place and call update(), so the chart animates instead of being rebuilt.
   */
  constructor() {
    effect(() => {
      const series = this.series();
      const monthly = this.granularity() === 'month';
      const labels = series.map((p) => this.label(p.date, monthly));
      const sets = [
        { label: 'Consumption', color: '#2563eb', data: series.map((p) => p.consumptionKwh) },
        { label: 'Generation', color: '#d99100', data: series.map((p) => p.generationKwh) },
        { label: 'Export', color: '#12a150', data: series.map((p) => p.exportKwh) },
      ].map((s) => ({
        label: s.label,
        data: s.data,
        borderColor: s.color,
        backgroundColor: s.color,
        tension: 0.3,
        pointRadius: series.length > 40 ? 0 : 3,
        borderWidth: 2,
      }));
      const unit = monthly ? 'kWh per month' : 'kWh per day';

      if (!this.chart) {
        this.chart = new Chart(this.canvas().nativeElement, {
          type: 'line',
          data: { labels, datasets: sets },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            interaction: { mode: 'index', intersect: false },
            plugins: { legend: { position: 'top' } },
            scales: { y: { beginAtZero: true, title: { display: true, text: unit } } },
          },
        });
      } else {
        this.chart.data.labels = labels;
        this.chart.data.datasets = sets;
        const y = this.chart.options.scales?.['y'] as { title?: { text?: string } } | undefined;
        if (y?.title) y.title.text = unit;
        this.chart.update();
      }
    });
  }

  /** Releases the canvas when the component is removed (avoids Chart.js's 'canvas already in use' error). */
  ngOnDestroy(): void {
    this.chart?.destroy();
  }

  /** X-axis label: 'Mar' for monthly points, '5 Mar' for daily ones. */
  private label(date: string, monthly: boolean): string {
    const d = new Date(`${date}T00:00:00`);
    return monthly
      ? d.toLocaleDateString('en-GB', { month: 'short' })
      : d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
  }
}
