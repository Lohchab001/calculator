let gratuityOutput = null;
let gratuityAiContent = '';
const gratuityCurrency = value => '₹' + money(value);

document.querySelectorAll('[data-sync]').forEach(slider => {
  const input = document.querySelector(`#form [name="${slider.dataset.sync}"]`);
  if (!input) return;
  input.addEventListener('input', () => { slider.value = input.value; });
  slider.addEventListener('input', () => { input.value = slider.value; });
});

setupCalculator({
  endpoint: '/api/gratuity',
  required: ['monthlySalary', 'yearsOfService'],
  render(out) {
    gratuityOutput = out;
    resetAiAssist($('aiOutput'), $('aiInsight'));
    gratuityAiContent = [
      'Calculator: Indian gratuity estimate',
      `Monthly Basic Pay plus DA: ${gratuityCurrency(out.monthlySalary)}`,
      `Years of continuous service: ${out.yearsOfService}`,
      `Employer coverage: ${out.coverage === 'covered' ? 'covered under the Payment of Gratuity Act' : 'not covered under the Payment of Gratuity Act'}`,
      `Annual salary increment used in the projection: ${out.annualIncrement}%`,
      `Effective years counted: ${out.yearsCounted}`,
      `Estimated gratuity payable: ${gratuityCurrency(out.gratuity)}`,
      `General five-year service threshold reached: ${out.eligible ? 'yes' : 'no'}`,
      `Illustrative tax-exempt portion: ${gratuityCurrency(out.taxExemptPortion)}`,
      `Potentially taxable excess: ${gratuityCurrency(out.potentiallyTaxableExcess)}`,
    ].join('\n');
    $('gratuity').textContent = gratuityCurrency(out.gratuity);
    $('yearsCounted').textContent = `${out.yearsCounted} ${out.yearsCounted === 1 ? 'year' : 'years'}`;
    $('salaryBase').textContent = gratuityCurrency(out.monthlySalary);
    $('taxExempt').textContent = gratuityCurrency(out.taxExemptPortion);
    $('taxableExcess').textContent = gratuityCurrency(out.potentiallyTaxableExcess);
    $('eligibility').textContent = out.eligible
      ? 'Eligible (5+ years completed)'
      : 'Below 5-year threshold — displays projected amount if completed';
    $('eligibility').classList.toggle('eligible', out.eligible);
    $('eligibility').classList.toggle('not-eligible', !out.eligible);

    const exemptPercent = out.gratuity > 0 ? out.taxExemptPortion / out.gratuity * 100 : 0;
    $('taxExemptBar').style.width = `${exemptPercent}%`;
    $('taxExcessBar').style.width = `${out.gratuity > 0 ? 100 - exemptPercent : 0}%`;
    $('taxNote').textContent = `Illustrative tax-exempt ceiling: ${gratuityCurrency(out.taxExemptionCeiling)}. Any amount above it may be taxable, subject to applicable tax rules.`;

    renderSteps(out.steps);
    renderTable(out.schedule.map(row => [
      row.year,
      gratuityCurrency(row.monthlySalary),
      row.yearsCounted,
      gratuityCurrency(row.gratuity),
    ]));
    drawGratuityChart(out.schedule);
  },
});

$('aiExplainButton').addEventListener('click', () => requestAiAssist({
  task: 'explain_calculator',
  content: gratuityAiContent,
  buttonEl: $('aiExplainButton'),
  outputEl: $('aiOutput'),
}));

$('gratuityCsv').addEventListener('click', () => {
  if (!gratuityOutput) return;
  const headers = ['Service year', 'Monthly salary base (INR)', 'Years counted', 'Estimated gratuity (INR)'];
  const rows = gratuityOutput.schedule.map(row => [row.year, row.monthlySalary, row.yearsCounted, row.gratuity]);
  const quote = value => `"${String(value).replace(/"/g, '""')}"`;
  const content = [headers, ...rows].map(row => row.map(quote).join(',')).join('\r\n');
  const url = URL.createObjectURL(new Blob([content], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'gratuity-projection.csv';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 0);
});

function drawGratuityChart(schedule) {
  const svg = $('gratuityChart');
  const width = 900;
  const height = 280;
  const margin = { left: 80, right: 24, top: 18, bottom: 38 };
  const plotWidth = width - margin.left - margin.right;
  const plotHeight = height - margin.top - margin.bottom;
  const maxValue = Math.max(1, ...schedule.map(row => row.gratuity));
  const ns = 'http://www.w3.org/2000/svg';
  const add = (tag, attrs, text) => {
    const node = document.createElementNS(ns, tag);
    Object.entries(attrs).forEach(([key, value]) => node.setAttribute(key, value));
    if (text != null) node.textContent = text;
    svg.append(node);
    return node;
  };
  const shortMoney = value => value >= 10000000 ? `₹${(value / 10000000).toFixed(1)}Cr` : value >= 100000 ? `₹${(value / 100000).toFixed(0)}L` : `₹${money(value)}`;
  svg.replaceChildren();

  for (let index = 0; index <= 4; index++) {
    const y = margin.top + plotHeight * index / 4;
    const value = maxValue * (1 - index / 4);
    add('line', { x1: margin.left, y1: y, x2: width - margin.right, y2: y, class: 'chart-grid' });
    add('text', { x: margin.left - 10, y: y + 4, 'text-anchor': 'end', class: 'chart-axis-label' }, shortMoney(value));
  }
  add('line', { x1: margin.left, y1: height - margin.bottom, x2: width - margin.right, y2: height - margin.bottom, class: 'chart-axis' });
  add('text', { x: margin.left, y: height - 8, class: 'chart-axis-label' }, `Year ${schedule[0].year}`);
  add('text', { x: width - margin.right, y: height - 8, 'text-anchor': 'end', class: 'chart-axis-label' }, `Year ${schedule[schedule.length - 1].year}`);
  const points = schedule.map((row, index) => {
    const x = margin.left + plotWidth * index / Math.max(1, schedule.length - 1);
    const y = margin.top + plotHeight * (1 - row.gratuity / maxValue);
    return `${x},${y}`;
  });
  add('polyline', { points: points.join(' '), fill: 'none', stroke: '#2563eb', 'stroke-width': '3', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' });
}
