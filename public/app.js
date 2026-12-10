// Retirement calculator page. Shared helpers come from common.js.
setupCalculator({
  endpoint: '/api/calculate',
  required: ['currentAge', 'retirementAge', 'lifeExpectancy', 'returnRate', 'annualExpense'],
  render(out) {
    $('corpus').textContent = money(out.corpus);
    $('yrs').textContent = out.yearsToRetire;
    $('ret').textContent = out.retirementYears;
    $('exp').textContent = money(out.expenseAtRetirement);
    $('sip').textContent = money(out.monthlyInvestment);
    renderSteps(out.steps);
    renderTable(out.schedule.map(r => [r.age, money(r.opening), money(r.expense), money(r.growth), money(r.closing)]));
  },
});
