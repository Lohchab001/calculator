// Wealth (SIP + lump sum) growth calculation.
// Assumes the lump sum is invested on day one, monthly investments are made at
// the start of each month, the monthly amount rises by the step-up % every
// year, and returns compound monthly at the equivalent of the annual rate.
function calculateWealth({ lumpSum = 0, monthlyInvestment = 0, stepUp = 0, returnRate, years, annualIncome = null }) {
  const r = returnRate / 100;
  const mr = Math.pow(1 + r, 1 / 12) - 1;
  const fullYears = Math.ceil(years);
  const totalMonths = Math.round(years * 12);

  const schedule = [];
  let balance = lumpSum;
  let totalInvested = lumpSum;
  let sip = monthlyInvestment;
  let month = 0;
  for (let y = 1; y <= fullYears && month < totalMonths; y++) {
    if (y > 1) sip *= 1 + stepUp / 100;
    const opening = balance;
    let investedThisYear = y === 1 ? lumpSum : 0;
    let sipThisYear = 0;
    for (let m = 0; m < 12 && month < totalMonths; m++, month++) {
      balance += sip;
      sipThisYear += sip;
      balance *= 1 + mr;
    }
    investedThisYear += sipThisYear;
    totalInvested += sipThisYear;
    schedule.push({
      year: y,
      monthly: sip,
      invested: investedThisYear,
      totalInvested,
      growth: balance - opening - investedThisYear,
      closing: balance,
    });
  }

  const futureValue = balance;
  const totalReturns = futureValue - totalInvested;
  const multiple = totalInvested > 0 ? futureValue / totalInvested : 0;
  const returnPct = totalInvested > 0 ? (totalReturns / totalInvested) * 100 : 0;
  const finalMonthly = schedule.length ? schedule[schedule.length - 1].monthly : monthlyInvestment;

  const fmt = n => Math.round(n).toLocaleString('en-IN');
  const parts = [];
  if (lumpSum > 0) parts.push(`${fmt(lumpSum)} once at the start`);
  if (monthlyInvestment > 0) parts.push(`${fmt(monthlyInvestment)} every month`);

  const steps = [
    {
      title: 'Your investment plan',
      summary: `You invest ${parts.join(' and ')} for ${years} years.${stepUp > 0 && monthlyInvestment > 0 ? ` Your monthly investment rises by ${stepUp}% each year, reaching ${fmt(finalMonthly)} in the final year.` : ''}`,
      description: 'A one-time investment starts earning from day one. Monthly investments add money regularly, and a yearly step-up lets your investment grow as your income grows. The longer you stay invested, the more time compounding has to work.',
    },
    {
      title: 'Total amount invested',
      summary: `Over ${years} years you put in a total of ${fmt(totalInvested)} from your own pocket.`,
      description: 'This is simply all the money you invest added together, before any returns. It is the part of your final wealth that comes from your savings.',
    },
    {
      title: 'Returns earned',
      summary: `At ${returnRate}% expected return a year, your investments earn ${fmt(totalReturns)} in returns.`,
      description: 'Each month your money earns a return, and next month that return also earns a return. This is compounding. Early investments get the most years to grow, which is why the growth column in the table below speeds up over time.',
    },
    {
      title: 'Final wealth',
      summary: `Your investments grow to ${fmt(futureValue)}, which is about ${multiple.toFixed(1)} times the amount you invested.`,
      description: 'Final wealth is the money you invested plus all the returns it earned. The year-by-year table below shows how the value builds up each year.',
    },
  ];

  let incomeShare = null;
  if (annualIncome > 0) {
    const monthlyIncome = annualIncome / 12;
    const firstYearInvested = schedule.length ? schedule[0].invested : 0;
    incomeShare = (firstYearInvested / annualIncome) * 100;
    const sipShare = (monthlyInvestment / monthlyIncome) * 100;
    const lines = [`Your annual income is ${fmt(annualIncome)}, about ${fmt(monthlyIncome)} a month.`];
    if (monthlyInvestment > 0) lines.push(`Your monthly investment of ${fmt(monthlyInvestment)} is about ${+sipShare.toFixed(1)}% of your monthly income.`);
    const months = +(lumpSum / monthlyIncome).toFixed(1);
    if (lumpSum > 0) lines.push(`The one-time investment of ${fmt(lumpSum)} equals about ${months} ${months === 1 ? 'month' : 'months'} of income.`);
    lines.push(`In the first year you invest ${fmt(firstYearInvested)} in total, about ${+incomeShare.toFixed(1)}% of your annual income.`);
    const advice = monthlyInvestment === 0
      ? 'A one-time investment usually comes from savings you already have, so make sure you keep enough aside for emergencies.'
      : sipShare >= 100
      ? 'This plan needs more than your income, so it is not sustainable as it stands. Consider starting with a smaller monthly amount and increasing it as your income grows.'
      : sipShare > 40
        ? 'This is a large share of your income. Make sure you still have enough for living expenses and an emergency fund before committing to it.'
        : 'This looks manageable at your income level. Keeping some savings aside for emergencies is still a good idea.';
    steps.push({
      title: 'Affordability check',
      summary: lines.join(' '),
      description: `We compare what you plan to invest with what you earn. ${advice}${stepUp > 0 && monthlyInvestment > 0 ? ' The yearly step-up assumes your income also rises, so check that your raises can keep up with it.' : ''}`,
    });
  }

  return { years, totalInvested, totalReturns, returnPct, futureValue, multiple, annualIncome: annualIncome > 0 ? annualIncome : null, incomeShare, steps, schedule };
}

function validateWealth(b) {
  const num = (v, d) => (v === '' || v == null ? d : +v);
  const f = {
    lumpSum: num(b.lumpSum, 0),
    monthlyInvestment: num(b.monthlyInvestment, 0),
    stepUp: num(b.stepUp, 0),
    returnRate: num(b.returnRate, NaN),
    years: num(b.years, NaN),
    annualIncome: num(b.annualIncome, null),
  };
  for (const [k, v] of Object.entries(f)) if (v !== null && !Number.isFinite(v)) return { error: `Invalid value for ${k}` };
  if (f.lumpSum < 0 || f.monthlyInvestment < 0) return { error: 'Investment amounts cannot be negative.' };
  if (f.lumpSum === 0 && f.monthlyInvestment === 0) return { error: 'Enter a one-time investment, a monthly investment, or both.' };
  if (f.years <= 0 || f.years > 60) return { error: 'Investment period must be between 1 month and 60 years.' };
  if (f.years * 12 < 1) return { error: 'Investment period must be at least 1 month.' };
  if (f.returnRate < 0 || f.returnRate > 50) return { error: 'Rate of return must be between 0 and 50.' };
  if (f.annualIncome !== null && f.annualIncome <= 0) return { error: 'Annual income must be greater than 0.' };
  if (f.stepUp < 0 || f.stepUp > 100) return { error: 'Yearly step-up must be between 0 and 100.' };
  return { value: f };
}

module.exports = { calculateWealth, validateWealth };
