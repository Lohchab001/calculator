const debtCurrency = value => '₹' + money(value);
const debtTabs = [...document.querySelectorAll('[data-debt-mode]')];
const debtPanels = [...document.querySelectorAll('[data-debt-panel]')];
let loanOutput = null;
let schedulePeriod = 'monthly';
let payoffOutput = null;
let loanAiContent = '';
let payoffAiContent = '';

function setDebtMode(mode) {
  debtTabs.forEach(tab => {
    const active = tab.dataset.debtMode === mode;
    tab.classList.toggle('active', active);
    tab.setAttribute('aria-selected', active ? 'true' : 'false');
  });
  debtPanels.forEach(panel => {
    const active = panel.dataset.debtPanel === mode;
    panel.classList.toggle('active', active);
    panel.querySelectorAll('input, select').forEach(input => { input.disabled = !active; });
  });
}

debtTabs.forEach(tab => tab.addEventListener('click', () => setDebtMode(tab.dataset.debtMode)));
setDebtMode('loan');

document.querySelectorAll('[data-loan-sync]').forEach(slider => {
  const input = document.querySelector(`#loanForm [name="${slider.dataset.loanSync}"]`);
  input.addEventListener('input', () => { slider.value = input.value; });
  slider.addEventListener('input', () => { input.value = slider.value; });
});

const debtRowsEl = $('debtRows');
const sampleDebts = [
  { name: 'Credit Card', balance: 180000, apr: 22.9, minimum: 6000 },
  { name: 'Car Loan', balance: 650000, apr: 9.2, minimum: 14000 },
  { name: 'Personal Loan', balance: 320000, apr: 14.5, minimum: 10500 },
];

function createDebtRow(debt = { name: '', balance: '', apr: '', minimum: '' }) {
  const row = document.createElement('div');
  row.className = 'debt-row';
  const fields = [
    ['name', 'Debt name', 'text', debt.name, ''],
    ['balance', 'Current balance (₹)', 'number', debt.balance, '0.01'],
    ['apr', 'Annual APR (%)', 'number', debt.apr, '0.01'],
    ['minimum', 'Minimum payment (₹)', 'number', debt.minimum, '0.01'],
  ];
  fields.forEach(([key, title, type, value, step]) => {
    const label = document.createElement('label');
    label.textContent = title;
    const input = document.createElement('input');
    input.type = type;
    input.dataset.debtField = key;
    input.value = value;
    if (type === 'number') {
      input.min = key === 'apr' ? '0' : '0.01';
      input.step = step;
    }
    if (key === 'name') input.maxLength = 60;
    label.append(input);
    row.append(label);
  });
  const remove = document.createElement('button');
  remove.type = 'button';
  remove.className = 'remove-debt';
  remove.textContent = 'Remove';
  remove.setAttribute('aria-label', `Remove ${debt.name || 'debt'}`);
  remove.addEventListener('click', () => row.remove());
  row.append(remove);
  return row;
}

sampleDebts.forEach(debt => debtRowsEl.append(createDebtRow(debt)));
$('addDebt').addEventListener('click', () => {
  if (debtRowsEl.children.length >= 20) {
    showDebtError('payoffError', 'You can add up to 20 debts.');
    return;
  }
  debtRowsEl.append(createDebtRow());
  $('payoffError').hidden = true;
});

$('extraDebtBudget').addEventListener('input', () => { $('extraDebtSlider').value = $('extraDebtBudget').value; });
$('extraDebtSlider').addEventListener('input', () => { $('extraDebtBudget').value = $('extraDebtSlider').value; });

$('loanForm').addEventListener('submit', async event => {
  event.preventDefault();
  $('loanError').hidden = true;
  $('loanResult').hidden = true;
  const data = Object.fromEntries(new FormData(event.currentTarget));
  const button = $('loanBtn');
  setLoading(button, true);
  try {
    const output = await postJson('/api/debt/loan', data);
    loanOutput = output;
    resetAiAssist($('loanAiOutput'), $('loanAiInsight'));
    loanAiContent = [
      'Calculator: Loan and EMI',
      `Loan principal: ${debtCurrency(Number(data.principal))}`,
      `Annual interest rate: ${data.annualRate}%`,
      `Loan tenure: ${data.tenure} ${data.tenureUnit}`,
      `Extra monthly prepayment: ${debtCurrency(Number(data.extraMonthly))}`,
      `One-time prepayment: ${debtCurrency(Number(data.lumpSumAmount))}`,
      `One-time prepayment month: ${data.lumpSumMonth || 'not set'}`,
      `Estimated monthly EMI: ${debtCurrency(output.emi)}`,
      `Estimated total interest: ${debtCurrency(output.totalInterest)}`,
      `Estimated total paid: ${debtCurrency(output.totalPaid)}`,
      `Interest saved with prepayments: ${debtCurrency(output.interestSaved)}`,
      `Months saved with prepayments: ${output.monthsSaved}`,
    ].join('\n');
    renderLoan(output);
    showResult('loanResult');
  } catch (error) {
    showDebtError('loanError', error.message);
  } finally {
    setLoading(button, false);
  }
});

$('payoffBtn').addEventListener('click', async () => {
  $('payoffError').hidden = true;
  $('payoffResult').hidden = true;
  const debts = [...debtRowsEl.querySelectorAll('.debt-row')].map(row => {
    const value = key => row.querySelector(`[data-debt-field="${key}"]`).value;
    return { name: value('name'), balance: value('balance'), apr: value('apr'), minimum: value('minimum') };
  });
  const button = $('payoffBtn');
  setLoading(button, true);
  try {
    const output = await postJson('/api/debt/payoff', {
      debts,
      extraMonthlyBudget: $('extraDebtBudget').value,
    });
    payoffOutput = output;
    resetAiAssist($('payoffAiOutput'), $('payoffAiInsight'));
    const totalDebt = debts.reduce((sum, debt) => sum + Number(debt.balance), 0);
    const totalMinimumPayments = debts.reduce((sum, debt) => sum + Number(debt.minimum), 0);
    const weightedAverageApr = totalDebt > 0
      ? debts.reduce((sum, debt) => sum + Number(debt.balance) * Number(debt.apr), 0) / totalDebt
      : 0;
    const scenarioSummary = (name, scenario) => [
      `${name} payoff months: ${scenario.monthsToPayoff == null ? 'beyond the 600-month simulation' : scenario.monthsToPayoff}`,
      `${name} estimated interest: ${debtCurrency(scenario.totalInterest)}`,
    ];
    payoffAiContent = [
      'Calculator: Debt payoff strategy comparison',
      `Number of debts: ${debts.length}`,
      `Total starting debt: ${debtCurrency(totalDebt)}`,
      `Total monthly minimum payments: ${debtCurrency(totalMinimumPayments)}`,
      `Balance-weighted average APR: ${weightedAverageApr.toFixed(2)}%`,
      `Extra monthly budget: ${debtCurrency(Number($('extraDebtBudget').value))}`,
      `Recommended strategy: ${output.recommendation}`,
      ...scenarioSummary('Snowball', output.snowball),
      ...scenarioSummary('Avalanche', output.avalanche),
      ...scenarioSummary('Minimum payment', output.baseline),
      `Estimated interest difference between accelerated strategies: ${debtCurrency(output.interestSaved)}`,
    ].join('\n');
    renderPayoff(output, debts.map(debt => debt.name));
    showResult('payoffResult');
  } catch (error) {
    showDebtError('payoffError', error.message);
  } finally {
    setLoading(button, false);
  }
});

$('loanAiExplainButton').addEventListener('click', () => requestAiAssist({
  task: 'explain_calculator',
  content: loanAiContent,
  buttonEl: $('loanAiExplainButton'),
  outputEl: $('loanAiOutput'),
}));

$('payoffAiExplainButton').addEventListener('click', () => requestAiAssist({
  task: 'explain_calculator',
  content: payoffAiContent,
  buttonEl: $('payoffAiExplainButton'),
  outputEl: $('payoffAiOutput'),
}));

async function postJson(url, payload) {
  const [response] = await Promise.all([
    fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }),
    sleep(500),
  ]);
  if (!(response.headers.get('content-type') || '').includes('application/json')) {
    throw new Error('Calculator API is unavailable. Restart the server and refresh the page.');
  }
  const output = await response.json();
  if (!response.ok) throw new Error(output.error || 'Unable to calculate.');
  return output;
}

function setLoading(button, loading) {
  button.disabled = loading;
  button.classList.toggle('loading', loading);
  const label = button.querySelector('.label');
  if (label) label.textContent = loading
    ? (button.id === 'loanBtn' ? 'Calculating...' : 'Simulating...')
    : (button.id === 'loanBtn' ? 'Calculate EMI' : 'Compare Payoff Strategies');
}

function showDebtError(id, message) {
  $(id).textContent = message;
  $(id).hidden = false;
}

function showResult(id) {
  const result = $(id);
  result.hidden = false;
  result.classList.remove('reveal');
  void result.offsetWidth;
  result.classList.add('reveal');
}

function renderLoan(output) {
  $('loanEmi').textContent = debtCurrency(output.emi);
  $('loanInterest').textContent = debtCurrency(output.totalInterest);
  $('loanTotal').textContent = debtCurrency(output.totalPaid);
  $('loanSaved').textContent = debtCurrency(output.interestSaved);
  $('loanTimeSaved').textContent = `${output.monthsSaved} months (${(output.monthsSaved / 12).toFixed(1)} years)`;
  const principal = output.schedule.reduce((sum, row) => sum + row.principalPaid, 0);
  const total = principal + output.totalInterest;
  $('loanPrincipalPart').textContent = debtCurrency(principal);
  $('loanInterestPart').textContent = debtCurrency(output.totalInterest);
  $('loanPrincipalBar').style.width = total > 0 ? `${principal / total * 100}%` : '0%';
  $('loanInterestBar').style.width = total > 0 ? `${output.totalInterest / total * 100}%` : '0%';
  renderLoanSchedule();
}

function setLoanSchedulePeriod(period) {
  schedulePeriod = period;
  document.querySelectorAll('[data-schedule]').forEach(button => button.classList.toggle('active', button.dataset.schedule === period));
  renderLoanSchedule();
}

document.querySelectorAll('[data-schedule]').forEach(button => button.addEventListener('click', () => setLoanSchedulePeriod(button.dataset.schedule)));

function renderLoanSchedule() {
  if (!loanOutput) return;
  const rows = schedulePeriod === 'yearly' ? loanOutput.yearlySchedule : loanOutput.schedule;
  const labels = schedulePeriod === 'yearly'
    ? ['Year', 'Beginning balance', 'EMI paid', 'Principal paid', 'Interest paid', 'Extra payment', 'Ending balance']
    : ['Month', 'Beginning balance', 'EMI', 'Principal paid', 'Interest paid', 'Extra payment', 'Ending balance'];
  renderTable('loanSchedule', labels, rows.map(row => [
    row.period,
    debtCurrency(row.beginningBalance),
    debtCurrency(row.emi),
    debtCurrency(row.principalPaid),
    debtCurrency(row.interestPaid),
    debtCurrency(row.extraPayment),
    debtCurrency(row.endingBalance),
  ]));
}

$('loanCsv').addEventListener('click', () => {
  if (!loanOutput) return;
  const rows = schedulePeriod === 'yearly' ? loanOutput.yearlySchedule : loanOutput.schedule;
  const headers = schedulePeriod === 'yearly'
    ? ['Year', 'Beginning balance', 'EMI paid', 'Principal paid', 'Interest paid', 'Extra payment', 'Ending balance']
    : ['Month', 'Beginning balance', 'EMI', 'Principal paid', 'Interest paid', 'Extra payment', 'Ending balance'];
  const csvRows = rows.map(row => [row.period, row.beginningBalance, row.emi, row.principalPaid, row.interestPaid, row.extraPayment, row.endingBalance]);
  downloadCsv(headers, csvRows, `loan-amortization-${schedulePeriod}.csv`);
});

function renderPayoff(output, debtNames) {
  const strategies = [
    ['Snowball', output.snowball],
    ['Avalanche', output.avalanche],
    ['Minimum only', output.baseline],
  ];
  $('comparisonCards').replaceChildren(...strategies.map(([label, result]) => {
    const card = document.createElement('article');
    card.className = 'comparison-card';
    const heading = document.createElement('h3');
    heading.textContent = label;
    const entries = [
      ['Debt-free', formatDebtFree(result.monthsToPayoff)],
      ['Total interest', debtCurrency(result.totalInterest)],
      ['Total paid', debtCurrency(result.totalPaid)],
    ];
    card.append(heading);
    entries.forEach(([name, value]) => {
      const line = document.createElement('p');
      const key = document.createElement('span');
      const val = document.createElement('strong');
      key.textContent = name;
      val.textContent = value;
      line.append(key, val);
      card.append(line);
    });
    return card;
  }));
  const strategyName = output.recommendation === 'avalanche' ? 'Avalanche' : 'Snowball';
  $('recommendedName').textContent = strategyName;
  $('recommendationDetail').textContent = output.monthsSaved == null
    ? `${strategyName} has the lower total interest in this estimate. One or both strategies exceed the 50-year simulation cap.`
    : `${strategyName} saves about ${debtCurrency(output.interestSaved)} in interest and ${output.monthsSaved} months compared with the other accelerated strategy.`;

  const warningMessages = [...new Set([...output.snowball.warnings, ...output.avalanche.warnings, ...output.baseline.warnings])];
  if ([output.snowball, output.avalanche, output.baseline].some(result => !result.paidOff)) warningMessages.push('At least one scenario did not reach debt-free status within the 600-month safety cap.');
  const warningEl = $('debtWarnings');
  warningEl.hidden = warningMessages.length === 0;
  warningEl.textContent = warningMessages.join(' ');

  renderPayoffOrder('snowballOrder', output.snowball.payoffOrder);
  renderPayoffOrder('avalancheOrder', output.avalanche.payoffOrder);
  drawPayoffChart(output, debtNames);
  renderPayoffSchedule(output);
}

function formatMonths(months) {
  const years = Math.floor(months / 12);
  const remaining = months % 12;
  if (!years) return `${remaining} mo`;
  return remaining ? `${years} yr ${remaining} mo` : `${years} yr`;
}

function formatDebtFree(months) {
  if (months == null) return 'Beyond 50 years';
  const date = new Date();
  date.setDate(1);
  date.setMonth(date.getMonth() + months);
  const dateLabel = new Intl.DateTimeFormat('en-IN', { month: 'short', year: 'numeric' }).format(date);
  return `${dateLabel} · ${formatMonths(months)} (${months} months)`;
}

function renderPayoffOrder(targetId, order) {
  const target = $(targetId);
  target.replaceChildren(...order.map(item => {
    const line = document.createElement('p');
    const name = document.createElement('span');
    const month = document.createElement('strong');
    name.textContent = item.name;
    month.textContent = item.payoffMonth ? `Month ${item.payoffMonth}` : 'Over 50 years';
    line.append(name, month);
    return line;
  }).sort((a, b) => {
    const month = el => parseInt(el.querySelector('strong').textContent.replace(/\D/g, ''), 10) || Number.MAX_SAFE_INTEGER;
    return month(a) - month(b);
  }));
}

function drawPayoffChart(output) {
  const svg = $('payoffChart');
  const width = 900;
  const height = 280;
  const margin = { left: 70, right: 24, top: 16, bottom: 40 };
  const plotWidth = width - margin.left - margin.right;
  const plotHeight = height - margin.top - margin.bottom;
  const series = [
    { name: 'Snowball', data: output.snowball.schedule, color: '#2563eb' },
    { name: 'Avalanche', data: output.avalanche.schedule, color: '#7c3aed' },
    { name: 'Minimum only', data: output.baseline.schedule, color: '#10b981' },
  ];
  const maxMonths = Math.max(1, ...series.map(item => item.data.length));
  const startingBalance = item => {
    const first = item.data[0];
    return first ? first.totalBalance + first.payment - first.interestPaid : 0;
  };
  const initialTotal = Math.max(0, ...series.map(startingBalance));
  const ceiling = Math.max(1, initialTotal);
  const ns = 'http://www.w3.org/2000/svg';
  const element = (tag, attrs, text) => {
    const node = document.createElementNS(ns, tag);
    Object.entries(attrs).forEach(([key, value]) => node.setAttribute(key, value));
    if (text != null) node.textContent = text;
    svg.append(node);
    return node;
  };
  svg.replaceChildren();

  for (let i = 0; i <= 4; i++) {
    const y = margin.top + (plotHeight * i / 4);
    const value = ceiling * (1 - i / 4);
    element('line', { x1: margin.left, y1: y, x2: width - margin.right, y2: y, class: 'chart-grid' });
    element('text', { x: margin.left - 10, y: y + 4, 'text-anchor': 'end', class: 'chart-axis-label' }, `₹${money(value)}`);
  }
  element('line', { x1: margin.left, y1: margin.top + plotHeight, x2: width - margin.right, y2: margin.top + plotHeight, class: 'chart-axis' });
  element('text', { x: margin.left, y: height - 8, class: 'chart-axis-label' }, 'Month 0');
  element('text', { x: width - margin.right, y: height - 8, 'text-anchor': 'end', class: 'chart-axis-label' }, `Month ${maxMonths}`);

  series.forEach(item => {
    const points = [];
    for (let month = 0; month <= maxMonths; month++) {
      const row = item.data[month - 1];
      const value = month === 0 ? initialTotal : row ? row.totalBalance : 0;
      const x = margin.left + plotWidth * month / maxMonths;
      const y = margin.top + plotHeight * (1 - value / ceiling);
      points.push(`${x},${y}`);
    }
    element('polyline', { points: points.join(' '), fill: 'none', stroke: item.color, 'stroke-width': '3', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' });
  });
}

function renderPayoffSchedule(output) {
  const names = output.snowball.schedule[0]?.debts.map(debt => debt.name) || output.avalanche.schedule[0]?.debts.map(debt => debt.name) || [];
  const headers = ['Month', 'Snowball remaining', 'Avalanche remaining', 'Minimum-only remaining'];
  names.forEach(name => headers.push(`Snowball — ${name}`));
  names.forEach(name => headers.push(`Avalanche — ${name}`));
  names.forEach(name => headers.push(`Minimum — ${name}`));
  const months = Math.max(output.snowball.schedule.length, output.avalanche.schedule.length, output.baseline.schedule.length);
  const series = [output.snowball, output.avalanche, output.baseline];
  const rows = [];
  for (let index = 0; index < months; index++) {
    const monthRows = series.map(result => result.schedule[index]);
    const balances = monthRows.map(row => row ? row.totalBalance : 0);
    const cells = [index + 1, ...balances.map(debtCurrency)];
    monthRows.forEach(row => names.forEach(name => cells.push(debtCurrency(row?.debts.find(debt => debt.name === name)?.balance || 0))));
    rows.push(cells);
  }
  renderTable('payoffSchedule', headers, rows);
}

$('payoffCsv').addEventListener('click', () => {
  if (!payoffOutput) return;
  const names = payoffOutput.snowball.schedule[0]?.debts.map(debt => debt.name) || [];
  const headers = ['Month', 'Snowball remaining', 'Avalanche remaining', 'Minimum-only remaining'];
  names.forEach(name => headers.push(`Snowball - ${name}`));
  names.forEach(name => headers.push(`Avalanche - ${name}`));
  names.forEach(name => headers.push(`Minimum - ${name}`));
  const months = Math.max(payoffOutput.snowball.schedule.length, payoffOutput.avalanche.schedule.length, payoffOutput.baseline.schedule.length);
  const strategies = [payoffOutput.snowball, payoffOutput.avalanche, payoffOutput.baseline];
  const rows = [];
  for (let index = 0; index < months; index++) {
    const monthRows = strategies.map(result => result.schedule[index]);
    const cells = [index + 1, ...monthRows.map(row => row ? row.totalBalance : 0)];
    monthRows.forEach(row => names.forEach(name => cells.push(row?.debts.find(debt => debt.name === name)?.balance || 0)));
    rows.push(cells);
  }
  downloadCsv(headers, rows, 'debt-payoff-strategies.csv');
});

function renderTable(id, headers, rows) {
  const table = $(id);
  table.querySelector('thead tr').replaceChildren(...headers.map(text => {
    const th = document.createElement('th');
    th.textContent = text;
    return th;
  }));
  table.querySelector('tbody').replaceChildren(...rows.map(values => {
    const tr = document.createElement('tr');
    values.forEach(value => {
      const td = document.createElement('td');
      td.textContent = value;
      tr.append(td);
    });
    return tr;
  }));
}

function downloadCsv(headers, rows, filename) {
  const quote = value => `"${String(value).replace(/"/g, '""')}"`;
  const content = [headers, ...rows].map(row => row.map(quote).join(',')).join('\r\n');
  const url = URL.createObjectURL(new Blob([content], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}
