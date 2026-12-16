const currency = n => '₹' + money(n);
let currentMode = 'corpus';
let goalAiContent = '';

const tabs = [...document.querySelectorAll('.goal-tab')];
const panels = [...document.querySelectorAll('.goal-panel')];

function setMode(mode) {
  currentMode = mode;
  $('mode').value = mode;
  tabs.forEach(tab => {
    const active = tab.dataset.mode === mode;
    tab.classList.toggle('active', active);
    tab.setAttribute('aria-selected', active ? 'true' : 'false');
  });
  panels.forEach(panel => {
    const active = panel.dataset.panel === mode;
    panel.classList.toggle('active', active);
    panel.querySelectorAll('input').forEach(input => { input.disabled = !active; });
  });
  $('result').hidden = true;
  $('error').hidden = true;
}

tabs.forEach(tab => tab.addEventListener('click', () => setMode(tab.dataset.mode)));
setMode('corpus');

document.querySelectorAll('[data-sync]').forEach(slider => {
  const panel = slider.closest('.goal-panel');
  const input = panel ? panel.querySelector(`[name="${slider.dataset.sync}"]`) : null;
  if (!input) return;
  const sync = () => { slider.value = input.value || slider.value; };
  input.addEventListener('input', sync);
  slider.addEventListener('input', () => { input.value = slider.value; });
});

$('form').addEventListener('submit', async event => {
  event.preventDefault();
  $('error').hidden = true;
  $('result').hidden = true;
  const btn = $('calcBtn');
  const label = btn.querySelector('.label');
  const data = Object.fromEntries(new FormData($('form')));
  btn.disabled = true;
  btn.classList.add('loading');
  label.textContent = 'Calculating...';
  try {
    const [response] = await Promise.all([
      fetch(`/api/goals/${currentMode}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      }),
      sleep(700),
    ]);
    const contentType = response.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) {
      throw new Error('Calculator API is unavailable. Please restart the server and refresh the page.');
    }
    const out = await response.json();
    if (!response.ok) throw new Error(out.error || 'Unable to calculate.');
    renderGoal(out);
    $('result').hidden = false;
    $('result').classList.remove('reveal');
    void $('result').offsetWidth;
    $('result').classList.add('reveal');
  } catch (err) {
    $('error').textContent = err.message;
    $('error').hidden = false;
  } finally {
    btn.disabled = false;
    btn.classList.remove('loading');
    label.textContent = 'Calculate';
  }
});

function setKpis(items) {
  $('kpis').replaceChildren(...items.flatMap(([label, value]) => {
    const dt = document.createElement('dt');
    const dd = document.createElement('dd');
    dt.textContent = label;
    dd.textContent = value;
    return [dt, dd];
  }));
}

function renderGoal(out) {
  const form = $('form');
  const value = name => Number(form.elements.namedItem(name).value || 0);
  resetAiAssist($('aiOutput'), $('aiInsight'));
  if (out.mode === 'corpus') {
    goalAiContent = [
      'Calculator: Target corpus',
      `Goal amount in today's value: INR ${money(value('goalAmountToday'))}`,
      `Time horizon: ${value('years')} years`,
      `Expected annual return: ${value('returnRate')}%`,
      `Expected inflation: ${value('inflation')}%`,
      `Annual investment step-up: ${value('stepUp')}%`,
      `Inflation-adjusted target: INR ${money(out.futureTarget)}`,
      `Projected existing savings: INR ${money(out.projectedExistingSavings)}`,
      `Required monthly investment: INR ${money(out.requiredMonthly)}`,
      `Total principal invested: INR ${money(out.totalPrincipalInvested)}`,
      `Estimated gains: INR ${money(out.totalEstimatedGains)}`,
    ].join('\n');
  } else if (out.mode === 'education') {
    goalAiContent = [
      'Calculator: Education fund',
      `Years until college: ${out.startYears}`,
      `Course duration: ${out.annualCosts.length} years`,
      `Annual course cost today: INR ${money(value('annualCostToday'))}`,
      `Education inflation: ${value('educationInflation')}%`,
      `Expected return before college: ${value('returnBeforeCollege')}%`,
      `Expected return during college: ${value('returnDuringCollege')}%`,
      `Annual savings step-up: ${value('stepUp')}%`,
      `Required college corpus: INR ${money(out.requiredCorpus)}`,
      `Projected existing fund: INR ${money(out.projectedExistingSavings)}`,
      `Required monthly savings: INR ${money(out.requiredMonthly)}`,
      `Total principal invested: INR ${money(out.totalPrincipalInvested || 0)}`,
    ].join('\n');
  } else if (out.mode === 'purchase') {
    goalAiContent = [
      'Calculator: Major purchase',
      `Purchase price today: INR ${money(value('purchasePriceToday'))}`,
      `Years to purchase: ${value('years')}`,
      `Down-payment percentage: ${value('downPaymentPct')}%`,
      `Upfront costs percentage: ${value('upfrontCostPct')}%`,
      `Expected annual savings return: ${value('returnRate')}%`,
      `Expected purchase-price inflation: ${value('assetInflation')}%`,
      `Annual savings step-up: ${value('stepUp')}%`,
      `Estimated future purchase price: INR ${money(out.futurePurchasePrice)}`,
      `Future down-payment and upfront target: INR ${money(out.futureUpfrontTarget)}`,
      `Required monthly savings: INR ${money(out.requiredMonthly)}`,
      `Estimated loan principal: INR ${money(out.loanPrincipal)}`,
      `Estimated monthly EMI: ${out.emi == null ? 'not provided' : `INR ${money(out.emi)}`}`,
    ].join('\n');
  }

  const alertEl = $('goalAlert');
  alertEl.hidden = !out.alreadyMet;
  alertEl.textContent = out.alreadyMet
    ? 'You are already on track: projected existing savings meet or exceed this goal.'
    : '';

  if (out.mode === 'corpus') {
    $('highlightLabel').textContent = out.goalName ? `${out.goalName} — inflation-adjusted target` : 'Inflation-adjusted target corpus';
    $('highlightValue').textContent = currency(out.futureTarget);
    setKpis([
      ['Projected existing savings', currency(out.projectedExistingSavings)],
      ['Required monthly investment', currency(out.requiredMonthly)],
      ['Total principal invested', currency(out.totalPrincipalInvested)],
      ['Estimated gains', currency(out.totalEstimatedGains)],
    ]);
    renderBreakdown(out.projectedExistingSavings, out.futureTarget, out.totalPrincipalInvested, out.totalEstimatedGains);
    renderSchedule(out.schedule, ['Year', 'Starting balance', 'Annual contribution', 'Investment gain', 'Ending balance'], r =>
      [r.year, currency(r.startingBalance), currency(r.annualContribution), currency(r.investmentGain), currency(r.endingBalance)]);
    renderSteps([
      { title: 'Inflation-adjusted target', summary: `${out.goalName || 'Your goal'} is worth ${currency(out.futureTarget)} after inflation.`, description: 'The target is grown by the annual inflation rate for the full time horizon.' },
      { title: 'Existing savings', summary: `Your current savings could grow to about ${currency(out.projectedExistingSavings)}.`, description: 'Existing savings earn the monthly equivalent of the stated annual return.' },
      { title: 'Monthly investment', summary: out.alreadyMet ? 'No additional monthly investment is required.' : `Start with about ${currency(out.requiredMonthly)} per month.`, description: 'Monthly savings rise by the annual step-up, where enabled. The starting amount is solved to reach the target.' },
    ]);
    $('methodNote').textContent = 'Assumes annual inflation, equivalent monthly compounding, monthly investments at the start of each month, and a fixed annual step-up. Estimates are not financial advice.';
  }

  if (out.mode === 'education') {
    $('highlightLabel').textContent = 'Required college corpus at entry';
    $('highlightValue').textContent = currency(out.requiredCorpus);
    setKpis([
      ['Projected existing fund', currency(out.projectedExistingSavings)],
      ['Required monthly savings', currency(out.requiredMonthly)],
      ['Years until college', String(out.startYears)],
      ['Total principal invested', currency(out.totalPrincipalInvested || 0)],
    ]);
    renderBreakdown(out.projectedExistingSavings, out.requiredCorpus, out.totalPrincipalInvested || 0, out.totalEstimatedGains || 0);
    if (out.schedule.length) {
      renderSchedule(out.schedule, ['Year', 'Starting balance', 'Annual contribution', 'Investment gain', 'Ending balance'], r =>
        [r.year, currency(r.startingBalance), currency(r.annualContribution), currency(r.investmentGain), currency(r.endingBalance)]);
    } else {
      renderEducationCosts(out.annualCosts);
    }
    renderSteps([
      { title: 'College start and course', summary: `College begins in ${out.startYears} years, with ${out.annualCosts.length} course years.`, description: 'Annual costs grow with education inflation through the course year.' },
      { title: 'Corpus required', summary: `The discounted cost of all course years is ${currency(out.requiredCorpus)}.`, description: 'Each course cost is discounted back to college entry using the stated post-start return.' },
      { title: 'Monthly savings', summary: out.alreadyMet ? 'No additional monthly savings are required.' : `Start with about ${currency(out.requiredMonthly)} per month.`, description: 'The amount is solved for the pre-college saving period, including optional annual step-ups.' },
    ]);
    $('methodNote').textContent = 'Annual course costs are inflation-adjusted by college-start and course year, then discounted to college entry. Estimates are not financial advice.';
  }

  if (out.mode === 'purchase') {
    $('highlightLabel').textContent = 'Future down-payment + upfront target';
    $('highlightValue').textContent = currency(out.futureUpfrontTarget);
    setKpis([
      ['Future purchase price', currency(out.futurePurchasePrice)],
      ['Projected existing savings', currency(out.projectedExistingSavings)],
      ['Required monthly savings', currency(out.requiredMonthly)],
      ['Implied loan principal', currency(out.loanPrincipal)],
      ['Estimated monthly EMI', out.emi == null ? 'Not provided' : currency(out.emi)],
    ]);
    renderBreakdown(out.projectedExistingSavings, out.futureUpfrontTarget, out.totalPrincipalInvested, out.totalEstimatedGains);
    renderSchedule(out.schedule, ['Year', 'Starting balance', 'Annual contribution', 'Investment gain', 'Ending balance'], r =>
      [r.year, currency(r.startingBalance), currency(r.annualContribution), currency(r.investmentGain), currency(r.endingBalance)]);
    renderSteps([
      { title: 'Future purchase price', summary: `The target purchase price is estimated at ${currency(out.futurePurchasePrice)}.`, description: 'The today-value price grows at the asset/price inflation rate for the purchase horizon.' },
      { title: 'Upfront target', summary: `Down-payment and upfront costs total ${currency(out.futureUpfrontTarget)}.`, description: 'The target combines the down-payment percentage and upfront buying costs.' },
      { title: 'Savings and loan', summary: `Save about ${currency(out.requiredMonthly)} monthly. The implied loan principal is ${currency(out.loanPrincipal)}.`, description: out.emi == null ? 'Add loan details to estimate an EMI.' : `Estimated EMI is ${currency(out.emi)} per month based on the entered interest rate and tenure.` },
    ]);
    $('methodNote').textContent = 'Assumes the purchase price grows with inflation and savings compound monthly. EMI is estimated using a standard reducing-balance loan formula. Estimates are not financial advice.';
  }
}

$('aiExplainButton').addEventListener('click', () => requestAiAssist({
  task: 'explain_calculator',
  content: goalAiContent,
  buttonEl: $('aiExplainButton'),
  outputEl: $('aiOutput'),
}));

function renderBreakdown(existing, target, principal, gains) {
  const progress = target > 0 ? Math.min(100, Math.max(0, existing / target * 100)) : 100;
  $('progressBar').style.width = progress + '%';
  $('progressExisting').textContent = `Projected: ${currency(existing)}`;
  $('progressTarget').textContent = `Target: ${currency(target)}`;
  const total = Math.max(0, principal + gains);
  const principalPct = total > 0 ? principal / total * 100 : 0;
  const gainsPct = total > 0 ? gains / total * 100 : 0;
  $('principalBar').style.width = principalPct + '%';
  $('gainsBar').style.width = gainsPct + '%';
  $('principalValue').textContent = currency(principal);
  $('gainsValue').textContent = currency(gains);
}

function renderSchedule(schedule, headers, mapRow) {
  $('scheduleHead').replaceChildren(...headers.map(text => {
    const th = document.createElement('th');
    th.textContent = text;
    return th;
  }));
  renderTable((schedule || []).map(mapRow));
  if (!schedule || schedule.length === 0) {
    $('schedule').querySelector('tbody').replaceChildren();
  }
}

function renderEducationCosts(costs) {
  $('scheduleHead').replaceChildren(...['Course year', 'Inflated annual cost', 'Discount period', 'Cost at college entry'].map(text => {
    const th = document.createElement('th');
    th.textContent = text;
    return th;
  }));
  renderTable(costs.map(r => [r.year, currency(r.inflatedCost), r.discountYears + ' years', currency(r.presentAtEntry)]));
}

renderSteps([]);
