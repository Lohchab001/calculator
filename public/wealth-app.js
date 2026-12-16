// Wealth calculator page. Shared helpers come from common.js.
let wealthAiContent = '';

setupCalculator({
  endpoint: '/api/wealth',
  required: ['returnRate', 'years'],
  render(out) {
    const form = $('form');
    const value = name => Number(form.elements.namedItem(name).value || 0);
    resetAiAssist($('aiOutput'), $('aiInsight'));
    wealthAiContent = [
      'Calculator: Wealth projection',
      `One-time investment: INR ${money(value('lumpSum'))}`,
      `Monthly investment: INR ${money(value('monthlyInvestment'))}`,
      `Annual investment step-up: ${value('stepUp')}%`,
      `Expected annual return: ${value('returnRate')}%`,
      `Investment period: ${value('years')} years`,
      `Total amount invested: INR ${money(out.totalInvested)}`,
      `Estimated returns: INR ${money(out.totalReturns)}`,
      `Estimated wealth at the end: INR ${money(out.futureValue)}`,
      `Wealth multiple: ${out.multiple.toFixed(1)}x`,
    ].join('\n');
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

$('aiExplainButton').addEventListener('click', () => requestAiAssist({
  task: 'explain_calculator',
  content: wealthAiContent,
  buttonEl: $('aiExplainButton'),
  outputEl: $('aiOutput'),
}));
