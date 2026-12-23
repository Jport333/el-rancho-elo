// Only the Chart.js 4.4.1 parts a line chart with a legend and a tooltip uses.
import {Chart, LineController, LineElement, PointElement, CategoryScale, LinearScale, Legend, Tooltip} from 'chart.js';
Chart.register(LineController, LineElement, PointElement, CategoryScale, LinearScale, Legend, Tooltip);
window.Chart = Chart;
