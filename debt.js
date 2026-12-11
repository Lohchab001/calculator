function calculateEmi(principal, monthlyRate, months) {
  if (monthlyRate === 0) return principal / months;
  const growth = Math.pow(1 + monthlyRate, months);
  return principal * monthlyRate * growth / (growth - 1);
}

function sumYearly(monthlySchedule) {
  const years = [];
  for (const row of monthlySchedule) {
    let year = years[years.length - 1];
    if (!year || Math.ceil(row.period / 12) !== year.period) {
      year = {
        period: Math.ceil(row.period / 12),
        beginningBalance: row.beginningBalance,
        emi: 0,
        principalPaid: 0,
        interestPaid: 0,
        extraPayment: 0,
        endingBalance: row.endingBalance,
      };
      years.push(year);
    }
    year.emi += row.emi;
    year.principalPaid += row.principalPaid;
    year.interestPaid += row.interestPaid;
    year.extraPayment += row.extraPayment;
    year.endingBalance = row.endingBalance;
  }
  return years;
}

function simulateLoan({ principal, annualRate, months, extraMonthly = 0, lumpSumMonth = 0, lumpSumAmount = 0 }) {
  const rate = annualRate / 100 / 12;
  const emi = calculateEmi(principal, rate, months);
  let balance = principal;
  let totalInterest = 0;
  let totalPaid = 0;
  const schedule = [];

  for (let period = 1; period <= months && balance > 0.000001; period++) {
    const beginningBalance = balance;
    const interestPaid = balance * rate;
    const scheduledPayment = Math.min(emi, balance + interestPaid);
    const scheduledPrincipal = Math.min(balance, scheduledPayment - interestPaid);
    const lumpSum = period === lumpSumMonth ? lumpSumAmount : 0;
    const extraPayment = Math.min(balance - scheduledPrincipal, extraMonthly + lumpSum);
    const principalPaid = scheduledPrincipal + extraPayment;
    balance = Math.max(0, balance - principalPaid);
    totalInterest += interestPaid;
    totalPaid += scheduledPayment + extraPayment;
    schedule.push({
      period,
      beginningBalance,
      emi: scheduledPayment,
      principalPaid,
      interestPaid,
      extraPayment,
      endingBalance: balance,
    });
  }

  return {
    emi,
    monthsToPayoff: schedule.length,
    totalInterest,
    totalPaid,
    schedule,
    yearlySchedule: sumYearly(schedule),
  };
}

function calculateLoan(input) {
  const months = input.tenureUnit === 'years' ? input.tenure * 12 : input.tenure;
  const baseline = simulateLoan({
    principal: input.principal,
    annualRate: input.annualRate,
    months,
  });
  const current = simulateLoan({
    principal: input.principal,
    annualRate: input.annualRate,
    months,
    extraMonthly: input.extraMonthly,
    lumpSumMonth: input.lumpSumMonth,
    lumpSumAmount: input.lumpSumAmount,
  });
  const hasPrepayment = input.extraMonthly > 0 || input.lumpSumAmount > 0;
  return {
    emi: baseline.emi,
    totalInterest: current.totalInterest,
    totalPaid: current.totalPaid,
    baselineInterest: baseline.totalInterest,
    baselineMonths: baseline.monthsToPayoff,
    interestSaved: hasPrepayment ? Math.max(0, baseline.totalInterest - current.totalInterest) : 0,
    monthsSaved: hasPrepayment ? Math.max(0, baseline.monthsToPayoff - current.monthsToPayoff) : 0,
    monthsToPayoff: current.monthsToPayoff,
    schedule: current.schedule,
    yearlySchedule: current.yearlySchedule,
    baselineSchedule: baseline.schedule,
  };
}

function compareDebt(a, b, strategy) {
  if (strategy === 'snowball') return a.balance - b.balance || b.apr - a.apr;
  return b.apr - a.apr || a.balance - b.balance;
}

function simulateDebtPayoff(debts, extraBudget, strategy, rollOverMinimums, maxMonths = 600) {
  const balances = debts.map(debt => ({
    name: debt.name,
    balance: debt.balance,
    apr: debt.apr,
    minimum: debt.minimum,
    payoffMonth: 0,
  }));
  const initialMinimums = debts.reduce((sum, debt) => sum + debt.minimum, 0);
  const budget = rollOverMinimums ? initialMinimums + extraBudget : initialMinimums;
  const monthlySchedule = [];
  const warnings = [];
  for (const debt of balances) {
    const monthlyInterest = debt.balance * debt.apr / 100 / 12;
    if (debt.minimum < monthlyInterest) {
      warnings.push(`${debt.name}: minimum payment does not cover the first month's interest.`);
    }
  }

  let totalInterest = 0;
  let totalPaid = 0;
  let previousTotal = balances.reduce((sum, debt) => sum + debt.balance, 0);
  let paidOff = previousTotal <= 0;

  for (let month = 1; month <= maxMonths && !paidOff; month++) {
    const interests = balances.map(debt => debt.balance > 0 ? debt.balance * debt.apr / 100 / 12 : 0);
    let monthInterest = 0;
    for (let i = 0; i < balances.length; i++) {
      balances[i].balance += interests[i];
      monthInterest += interests[i];
    }
    totalInterest += monthInterest;
    let monthPaid = 0;
    const paidMinimums = [];

    for (const debt of balances) {
      if (debt.balance <= 0) {
        paidMinimums.push(0);
        continue;
      }
      const payment = Math.min(debt.minimum, debt.balance);
      debt.balance -= payment;
      monthPaid += payment;
      paidMinimums.push(payment);
      if (debt.balance <= 0.000001) {
        debt.balance = 0;
        if (!debt.payoffMonth) debt.payoffMonth = month;
      }
    }

    if (rollOverMinimums) {
      let pool = Math.max(0, budget - monthPaid);
      while (pool > 0.000001) {
        const active = balances.filter(debt => debt.balance > 0.000001).sort((a, b) => compareDebt(a, b, strategy));
        if (!active.length) break;
        const target = active[0];
        const payment = Math.min(pool, target.balance);
        target.balance -= payment;
        pool -= payment;
        monthPaid += payment;
        if (target.balance <= 0.000001) {
          target.balance = 0;
          if (!target.payoffMonth) target.payoffMonth = month;
        }
      }
    }

    totalPaid += monthPaid;
    const totalBalance = balances.reduce((sum, debt) => sum + debt.balance, 0);
    monthlySchedule.push({
      month,
      totalBalance,
      interestPaid: monthInterest,
      payment: monthPaid,
      debts: balances.map(debt => ({ name: debt.name, balance: debt.balance })),
    });
    paidOff = totalBalance <= 0.000001;
    if (!paidOff && totalBalance >= previousTotal && month > 1) {
      const allMinimumsBelowInterest = balances.every(debt => debt.balance <= 0 || debt.minimum < debt.balance * debt.apr / 100 / 12);
      if (!rollOverMinimums || extraBudget <= 0 || allMinimumsBelowInterest) break;
    }
    previousTotal = totalBalance;
  }

  return {
    strategy,
    monthsToPayoff: paidOff ? monthlySchedule.length : null,
    totalInterest,
    totalPaid,
    paidOff,
    warnings,
    payoffOrder: balances.map(({ name, payoffMonth }) => ({ name, payoffMonth: payoffMonth || null })),
    schedule: monthlySchedule,
  };
}

function calculateDebtPayoff({ debts, extraMonthlyBudget }) {
  const snowball = simulateDebtPayoff(debts, extraMonthlyBudget, 'snowball', true);
  const avalanche = simulateDebtPayoff(debts, extraMonthlyBudget, 'avalanche', true);
  const baseline = simulateDebtPayoff(debts, 0, 'baseline', false);
  const interestSaved = snowball.totalInterest - avalanche.totalInterest;
  const monthsSaved = snowball.monthsToPayoff != null && avalanche.monthsToPayoff != null
    ? snowball.monthsToPayoff - avalanche.monthsToPayoff
    : null;
  return {
    snowball,
    avalanche,
    baseline,
    recommendation: interestSaved >= 0 ? 'avalanche' : 'snowball',
    interestSaved: Math.abs(interestSaved),
    monthsSaved: monthsSaved == null ? null : Math.abs(monthsSaved),
  };
}

function validateLoan(body) {
  const values = {
    principal: +body.principal,
    annualRate: +body.annualRate,
    tenure: +body.tenure,
    tenureUnit: body.tenureUnit || 'years',
    extraMonthly: body.extraMonthly === '' || body.extraMonthly == null ? 0 : +body.extraMonthly,
    lumpSumMonth: body.lumpSumMonth === '' || body.lumpSumMonth == null ? 0 : +body.lumpSumMonth,
    lumpSumAmount: body.lumpSumAmount === '' || body.lumpSumAmount == null ? 0 : +body.lumpSumAmount,
  };
  if (!['principal', 'annualRate', 'tenure', 'extraMonthly', 'lumpSumMonth', 'lumpSumAmount'].every(key => Number.isFinite(values[key]))) return { error: 'Please enter valid numeric loan values.' };
  if (values.principal <= 0) return { error: 'Loan amount must be greater than zero.' };
  if (values.annualRate < 0 || values.annualRate > 100) return { error: 'Annual interest rate must be between 0 and 100%.' };
  if (!['years', 'months'].includes(values.tenureUnit)) return { error: 'Choose years or months for the loan tenure.' };
  if (values.tenure <= 0 || (values.tenureUnit === 'years' ? values.tenure * 12 : values.tenure) > 1200) return { error: 'Loan tenure must be between 1 month and 100 years.' };
  if (values.extraMonthly < 0 || values.lumpSumAmount < 0) return { error: 'Prepayments cannot be negative.' };
  const months = values.tenureUnit === 'years' ? values.tenure * 12 : values.tenure;
  if (values.lumpSumAmount > 0 && (values.lumpSumMonth < 1 || values.lumpSumMonth > months)) return { error: 'Lump-sum prepayment month must be within the loan term.' };
  return { value: values };
}

function validateDebtPayoff(body) {
  if (!Array.isArray(body.debts) || body.debts.length < 1 || body.debts.length > 20) return { error: 'Add between 1 and 20 debts.' };
  const debts = [];
  for (let i = 0; i < body.debts.length; i++) {
    const input = body.debts[i] || {};
    const debt = {
      name: String(input.name || `Debt ${i + 1}`).trim().slice(0, 60),
      balance: +input.balance,
      apr: +input.apr,
      minimum: +input.minimum,
    };
    if (!debt.name || !Number.isFinite(debt.balance) || !Number.isFinite(debt.apr) || !Number.isFinite(debt.minimum)) return { error: `Enter valid values for debt ${i + 1}.` };
    if (debt.balance <= 0) return { error: 'Each debt balance must be greater than zero.' };
    if (debt.apr < 0 || debt.apr > 100) return { error: 'Debt APR must be between 0 and 100%.' };
    if (debt.minimum <= 0) return { error: 'Minimum payments must be greater than zero.' };
    debts.push(debt);
  }
  const extraMonthlyBudget = body.extraMonthlyBudget === '' || body.extraMonthlyBudget == null ? 0 : +body.extraMonthlyBudget;
  if (!Number.isFinite(extraMonthlyBudget) || extraMonthlyBudget < 0) return { error: 'Extra monthly budget cannot be negative.' };
  return { value: { debts, extraMonthlyBudget } };
}

module.exports = {
  calculateLoan,
  validateLoan,
  calculateDebtPayoff,
  validateDebtPayoff,
  simulateLoan,
  simulateDebtPayoff,
};
