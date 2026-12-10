// Wealth calculator page. Shared helpers come from common.js.
setupCalculator({
  endpoint: '/api/wealth',
  required: ['returnRate', 'years'],
  render(out) {
    $('fv').textContent = money(out.futureValue);
    $('invested').textContent = money(out.totalInvested);
    $('returns').textContent = money(out.totalReturns);
    $('returnPct').textContent = out.returnPct.toFixed(1) + '%';
    $('share').textContent = out.incomeShare == null ? '' : (+out.incomeShare.toFixed(1)) + '%';
    document.querySelectorAll('.income-row').forEach(el => { el.hidden = out.incomeShare == null; });
    $('multiple').textContent = out.multiple.toFixed(1) + 'x';
    renderSteps(out.steps);
    renderTable(out.schedule.map(r => [r.year, money(r.monthly), money(r.invested), money(r.totalInvested), money(r.growth), money(r.closing)]));
  },
});
