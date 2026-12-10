// Retirement corpus calculation.
// Assumes expenses grow with inflation, are withdrawn at the start of each
// retirement year, and the remaining corpus earns the expected return.
function calculate({ currentAge, retirementAge, lifeExpectancy, returnRate, annualExpense, inflation = 6 }) {
  const r = returnRate / 100;
  const i = inflation / 100;
  const yearsToRetire = retirementAge - currentAge;
  const retirementYears = lifeExpectancy - retirementAge;

  const expenseAtRetirement = annualExpense * Math.pow(1 + i, yearsToRetire);

  // Present value at retirement of inflation-growing withdrawals (annuity due).
  const g = (1 + i) / (1 + r);
  const factor = Math.abs(g - 1) < 1e-12 ? retirementYears : (1 - Math.pow(g, retirementYears)) / (1 - g);
  const corpus = expenseAtRetirement * factor;

  // Monthly investment needed to build the corpus by retirement.
  const mr = Math.pow(1 + r, 1 / 12) - 1;
  const months = yearsToRetire * 12;
  const monthlyInvestment = mr === 0 ? corpus / months : (corpus * mr) / (Math.pow(1 + mr, months) - 1);

  const fmt = n => Math.round(n).toLocaleString('en-IN');
  const steps = [
    {
      title: 'Time periods',
      summary: `You have ${yearsToRetire} years until retirement at age ${retirementAge}. Your retirement is planned to last ${retirementYears} years, up to age ${lifeExpectancy}.`,
      description: 'The years before retirement are your saving period. The years after retirement are the period your savings must last. A longer retirement needs a bigger corpus, and a longer saving period makes each monthly investment smaller.',
    },
    {
      title: 'Expense at retirement',
      summary: `Your current annual expense of ${fmt(annualExpense)} grows with ${inflation}% yearly inflation. By retirement it becomes ${fmt(expenseAtRetirement)} per year.`,
      description: 'Prices rise every year, so the lifestyle you pay for today will cost more when you retire. We increase your current expense by the inflation rate for each year until retirement. This is the amount you will need in your first year of retirement.',
    },
    {
      title: 'Retirement corpus required',
      summary: `To fund ${retirementYears} years of rising expenses while the remaining money earns ${returnRate}% a year, you need a corpus of ${fmt(corpus)} at retirement.`,
      description: 'Your expenses keep rising every year of retirement, but the money you have not yet spent keeps earning returns. We add up the cost of every retirement year and allow for those returns. The result is the amount that, once invested, pays each year\'s expense and runs down to about zero at your life expectancy. The year-by-year table below shows this.',
    },
    {
      title: 'Monthly investment needed',
      summary: `To build this corpus in ${yearsToRetire} years at ${returnRate}% expected return, you need to invest about ${fmt(monthlyInvestment)} every month.`,
      description: 'We work out the fixed amount you must invest each month so that, with returns compounding over the years, your savings reach the corpus on the day you retire. Starting earlier or earning a higher return lowers this amount.',
    },
  ];

  // Year-by-year proof: the corpus runs down to about zero at life expectancy.
  const schedule = [];
  let balance = corpus;
  for (let y = 0; y < retirementYears; y++) {
    const expense = expenseAtRetirement * Math.pow(1 + i, y);
    const opening = balance;
    const growth = (opening - expense) * r;
    balance = opening - expense + growth;
    schedule.push({ age: retirementAge + y, opening, expense, growth, closing: balance });
  }

  return { yearsToRetire, retirementYears, inflation, expenseAtRetirement, corpus, monthlyInvestment, steps, schedule };
}

function validate(b) {
  const f = {
    currentAge: +b.currentAge, retirementAge: +b.retirementAge, lifeExpectancy: +b.lifeExpectancy,
    returnRate: +b.returnRate, annualExpense: +b.annualExpense,
    inflation: b.inflation === '' || b.inflation == null ? 6 : +b.inflation,
  };
  for (const [k, v] of Object.entries(f)) if (!Number.isFinite(v)) return { error: `Invalid value for ${k}` };
  if (f.currentAge < 0 || f.currentAge >= f.retirementAge) return { error: 'Retirement age must be greater than current age.' };
  if (f.retirementAge >= f.lifeExpectancy) return { error: 'Life expectancy must be greater than retirement age.' };
  if (f.lifeExpectancy > 120) return { error: 'Life expectancy must be 120 or less.' };
  if (f.annualExpense <= 0) return { error: 'Annual expense must be greater than 0.' };
  if (f.returnRate < 0 || f.returnRate > 50 || f.inflation < 0 || f.inflation > 50) return { error: 'Rates must be between 0 and 50.' };
  return { value: f };
}

module.exports = { calculate, validate };
