// Retirement calculator page. Shared helpers come from common.js.
let retirementAiContent = '';

setupCalculator({
  endpoint: '/api/calculate',
  required: ['currentAge', 'retirementAge', 'lifeExpectancy', 'returnRate', 'annualExpense'],
  render(out) {
    const form = $('form');
    const value = name => Number(form.elements.namedItem(name).value || 0);
    resetAiAssist($('aiOutput'), $('aiInsight'));
    retirementAiContent = [
      'Calculator: Retirement planning',
      `Current age: ${value('currentAge')}`,
      `Retirement age: ${value('retirementAge')}`,
      `Life expectancy: ${value('lifeExpectancy')}`,
      `Expected annual return: ${value('returnRate')}%`,
      `Current annual expenses: INR ${money(value('annualExpense'))}`,
      `Assumed inflation: ${out.inflation}%`,
      `Years until retirement: ${out.yearsToRetire}`,
      `Years in retirement: ${out.retirementYears}`,
      `Annual expense at retirement: INR ${money(out.expenseAtRetirement)}`,
      `Estimated retirement corpus: INR ${money(out.corpus)}`,
      `Estimated monthly investment: INR ${money(out.monthlyInvestment)}`,
    ].join('\n');
    $('corpus').textContent = money(out.corpus);
    $('yrs').textContent = out.yearsToRetire;
    $('ret').textContent = out.retirementYears;
    $('exp').textContent = money(out.expenseAtRetirement);
    $('sip').textContent = money(out.monthlyInvestment);
    renderSteps(out.steps);
    renderTable(out.schedule.map(r => [r.age, money(r.opening), money(r.expense), money(r.growth), money(r.closing)]));
  },
});

$('aiExplainButton').addEventListener('click', () => requestAiAssist({
  task: 'explain_calculator',
  content: retirementAiContent,
  buttonEl: $('aiExplainButton'),
  outputEl: $('aiOutput'),
}));
