import { Component, AfterViewInit, ViewChild, ElementRef, Inject, PLATFORM_ID, Input } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import Chart from 'chart.js/auto';

@Component({
  selector: 'app-graph-section',
  template: `<canvas #chartCanvas></canvas>`
})
export class GraphSectionComponent implements AfterViewInit {
  @ViewChild('chartCanvas', { static: true }) chartCanvas!: ElementRef<HTMLCanvasElement>;
  @Input() period: string = 'month';

  constructor(@Inject(PLATFORM_ID) private platformId: Object) {}

  ngAfterViewInit() {
    if (isPlatformBrowser(this.platformId)) {
      const ctx = this.chartCanvas.nativeElement.getContext('2d');
      if (ctx) {
        new Chart(ctx, {
          type: 'line',
          data: { labels: [], datasets: [] }
        });
      } else {
        console.error('Failed to get canvas context for Chart.js');
      }
    }
  }
}
