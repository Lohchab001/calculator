function monthlyRate(annualPercent) {
  const annual = Number(annualPercent) / 100;
  const rate = Math.pow(1 + annual, 1 / 12) - 1;
  return Math.abs(rate) < 1e-12 ? 0 : rate;
}

function futureValueOfSavings(savings, annualReturn, years) {
  const months = Math.round(Number(years) * 12);
  const mr = monthlyRate(annualReturn);
  let balance = Number(savings) || 0;
  for (let month = 0; month < months; month++) balance *= 1 + mr;
  return balance;
}

function projectSavings({ startingSavings = 0, startingPmt = 0, annualReturn = 0, annualStepUp = 0, years = 0, target = null }) {
  const mr = monthlyRate(annualReturn);
  const stepFactor = 1 + Number(annualStepUp) / 100;
  const months = Math.max(0, Math.round(Number(years) * 12));
  let balance = Number(startingSavings) || 0;
  let pmt = Math.max(0, Number(startingPmt) || 0);
  let totalContributions = 0;
  let month = 0;
  const schedule = [];

  for (let year = 1; year <= Math.ceil(months / 12); year++) {
    const startingBalance = balance;
    let annualContribution = 0;
    for (let m = 0; m < 12 && month < months; m++, month++) {
      balance += pmt;
      annualContribution += pmt;
      totalContributions += pmt;
      balance *= 1 + mr;
    }
    if (year < Math.ceil(months / 12)) pmt *= stepFactor;
    schedule.push({
      year,
      startingBalance,
      annualContribution,
      investmentGain: balance - startingBalance - annualContribution,
      endingBalance: balance,
    });
  }

  return { endingBalance: balance, totalContributions, schedule };
}

function solveStartingPmt({ startingSavings, target, annualReturn, annualStepUp, years }) {
  if (years <= 0) return { requiredMonthly: Math.max(0, target - startingSavings), schedule: [] };
  const projectedSavings = futureValueOfSavings(startingSavings, annualReturn, years);
  if (projectedSavings >= target) return {
    requiredMonthly: 0,
    alreadyMet: true,
    projectedExistingSavings: projectedSavings,
  };

  const residual = target - projectedSavings;
  let low = 0;
  let high = Math.max(residual * 2, 1000);
  for (let i = 0; i < 80; i++) {
    const projected = projectSavings({
      startingSavings,
      startingPmt: high,
      annualReturn,
      annualStepUp,
      years,
    }).endingBalance;
    if (projected >= target) break;
    high *= 2;
  }
  for (let i = 0; i < 80; i++) {
    const mid = (low + high) / 2;
    const projected = projectSavings({
      startingSavings,
      startingPmt: mid,
      annualReturn,
      annualStepUp,
      years,
    }).endingBalance;
    if (projected < target) low = mid;
    else high = mid;
  }

  const requiredMonthly = high;
  const projection = projectSavings({
    startingSavings,
    startingPmt: requiredMonthly,
    annualReturn,
    annualStepUp,
    years,
  });
  return {
    requiredMonthly,
    alreadyMet: false,
    projectedExistingSavings: projectedSavings,
    projectedFinalValue: projection.endingBalance,
    schedule: projection.schedule,
  };
}

function calculateCorpus(b) {
  const goalName = b.goalName ? String(b.goalName).trim() : 'Your goal';
  const years = b.years;
  const futureTarget = b.goalAmountToday * Math.pow(1 + b.inflation / 100, years);
  const existing = futureValueOfSavings(b.currentSavings, b.returnRate, years);

  if (years <= 0) {
    const shortfall = Math.max(0, futureTarget - b.currentSavings);
    return {
      mode: 'corpus',
      goalName,
      futureTarget,
      projectedExistingSavings: b.currentSavings,
      requiredMonthly: 0,
      totalPrincipalInvested: b.currentSavings + shortfall,
      totalEstimatedGains: 0,
      alreadyMet: shortfall === 0,
      immediateShortfall: shortfall,
      schedule: [],
    };
  }

  const solved = solveStartingPmt({
    startingSavings: b.currentSavings,
    target: futureTarget,
    annualReturn: b.returnRate,
    annualStepUp: b.stepUp,
    years,
  });
  const projection = solved.requiredMonthly === 0
    ? projectSavings({ startingSavings: b.currentSavings, startingPmt: 0, annualReturn: b.returnRate, annualStepUp: b.stepUp, years })
    : { schedule: solved.schedule, totalContributions: solved.schedule.reduce((sum, r) => sum + r.annualContribution, 0), endingBalance: solved.projectedFinalValue };
  const totalPrincipal = b.currentSavings + projection.totalContributions;

  return {
    mode: 'corpus',
    goalName,
    futureTarget,
    projectedExistingSavings: existing,
    requiredMonthly: solved.requiredMonthly,
    totalPrincipalInvested: totalPrincipal,
    totalEstimatedGains: projection.endingBalance - totalPrincipal,
    alreadyMet: Boolean(solved.alreadyMet),
    schedule: projection.schedule,
  };
}

function calculateEducation(b) {
  const startYears = Math.max(0, b.startAge - b.currentAge);
  const courseDuration = b.duration;
  const annualCosts = [];
  let requiredCorpus = 0;

  for (let k = 0; k < courseDuration; k++) {
    const inflatedCost = b.annualCostToday * Math.pow(1 + b.educationInflation / 100, startYears + k);
    const discountYears = k;
    const annualPost = b.returnDuringCollege / 100;
    const presentAtEntry = Math.abs(annualPost) < 1e-12
      ? inflatedCost
      : inflatedCost / Math.pow(1 + annualPost, discountYears);
    annualCosts.push({ year: k + 1, inflatedCost, discountYears, presentAtEntry });
    requiredCorpus += presentAtEntry;
  }

  if (startYears <= 0) {
    const shortfall = Math.max(0, requiredCorpus - b.existingFund);
    return {
      mode: 'education',
      startYears,
      requiredCorpus,
      projectedExistingSavings: b.existingFund,
      requiredMonthly: 0,
      alreadyMet: shortfall === 0,
      immediateShortfall: shortfall,
      annualCosts,
      schedule: [],
    };
  }

  const solved = solveStartingPmt({
    startingSavings: b.existingFund,
    target: requiredCorpus,
    annualReturn: b.returnBeforeCollege,
    annualStepUp: b.stepUp || 0,
    years: startYears,
  });
  const projection = solved.requiredMonthly === 0
    ? projectSavings({ startingSavings: b.existingFund, startingPmt: 0, annualReturn: b.returnBeforeCollege, annualStepUp: b.stepUp || 0, years: startYears })
    : { schedule: solved.schedule, totalContributions: solved.schedule.reduce((sum, r) => sum + r.annualContribution, 0), endingBalance: solved.projectedFinalValue };

  return {
    mode: 'education',
    startYears,
    requiredCorpus,
    projectedExistingSavings: solved.projectedExistingSavings,
    requiredMonthly: solved.requiredMonthly,
    alreadyMet: Boolean(solved.alreadyMet),
    totalPrincipalInvested: b.existingFund + (projection.totalContributions || 0),
    totalEstimatedGains: (projection.endingBalance || 0) - b.existingFund - (projection.totalContributions || 0),
    annualCosts,
    schedule: projection.schedule,
  };
}

function calculatePurchase(b) {
  const futurePurchasePrice = b.purchasePriceToday * Math.pow(1 + b.assetInflation / 100, b.years);
  const futureUpfrontTarget = futurePurchasePrice * (b.downPaymentPct + b.upfrontCostPct) / 100;
  const downPaymentTarget = futurePurchasePrice * b.downPaymentPct / 100;
  const solved = b.years <= 0
    ? { requiredMonthly: Math.max(0, futureUpfrontTarget - b.currentSavings), alreadyMet: futureUpfrontTarget <= b.currentSavings, schedule: [], projectedExistingSavings: b.currentSavings }
    : solveStartingPmt({
      startingSavings: b.currentSavings,
      target: futureUpfrontTarget,
      annualReturn: b.returnRate,
      annualStepUp: b.stepUp || 0,
      years: b.years,
    });

  const projection = solved.requiredMonthly === 0
    ? projectSavings({ startingSavings: b.currentSavings, startingPmt: 0, annualReturn: b.returnRate, annualStepUp: b.stepUp || 0, years: b.years })
    : { schedule: solved.schedule || [], totalContributions: (solved.schedule || []).reduce((sum, r) => sum + r.annualContribution, 0), endingBalance: solved.projectedFinalValue };

  const loanPrincipal = futurePurchasePrice * (1 - b.downPaymentPct / 100);
  let emi = null;
  if (b.loanInterestRate != null && b.loanTenureYears != null) {
    const months = b.loanTenureYears * 12;
    const mr = monthlyRate(b.loanInterestRate);
    emi = months <= 0 || loanPrincipal <= 0 ? 0 : mr === 0
      ? loanPrincipal / months
      : loanPrincipal * mr / (1 - Math.pow(1 + mr, -months));
  }

  return {
    mode: 'purchase',
    futurePurchasePrice,
    futureUpfrontTarget,
    downPaymentTarget,
    projectedExistingSavings: solved.projectedExistingSavings,
    requiredMonthly: solved.requiredMonthly,
    alreadyMet: Boolean(solved.alreadyMet),
    totalPrincipalInvested: b.currentSavings + (projection.totalContributions || 0),
    totalEstimatedGains: (projection.endingBalance || futureUpfrontTarget) - b.currentSavings - (projection.totalContributions || 0),
    loanPrincipal,
    emi,
    schedule: projection.schedule,
  };
}

function validateNumberObject(b, requiredKeys) {
  for (const key of requiredKeys) {
    if (b[key] === '' || b[key] == null) return { error: `Invalid value for ${key}` };
  }
  return null;
}

function validateGoal(mode, b) {
  if (mode === 'corpus') {
    const f = {
      goalName: b.goalName || '',
      goalAmountToday: +b.goalAmountToday,
      currentSavings: b.currentSavings === '' || b.currentSavings == null ? 0 : +b.currentSavings,
      years: +b.years,
      returnRate: +b.returnRate,
      inflation: b.inflation === '' || b.inflation == null ? 0 : +b.inflation,
      stepUp: b.stepUp === '' || b.stepUp == null ? 0 : +b.stepUp,
    };
    if (!Number.isFinite(f.goalAmountToday) || !Number.isFinite(f.currentSavings) || !Number.isFinite(f.years) || !Number.isFinite(f.returnRate) || !Number.isFinite(f.inflation) || !Number.isFinite(f.stepUp)) return { error: 'Please enter valid numeric values.' };
    if (f.goalAmountToday < 0 || f.currentSavings < 0) return { error: 'Goal amounts cannot be negative.' };
    if (f.years < 0 || f.years > 100) return { error: 'Time horizon must be between 0 and 100 years.' };
    if (f.returnRate < 0 || f.returnRate > 50 || f.inflation < 0 || f.inflation > 50 || f.stepUp < 0 || f.stepUp > 100) return { error: 'Rates must be between 0 and 50%, and step-up between 0 and 100%.' };
    return { value: f };
  }

  if (mode === 'education') {
    const f = {
      currentAge: +b.currentAge,
      startAge: +b.startAge,
      duration: b.duration === '' || b.duration == null ? 4 : +b.duration,
      annualCostToday: +b.annualCostToday,
      existingFund: b.existingFund === '' || b.existingFund == null ? 0 : +b.existingFund,
      educationInflation: b.educationInflation === '' || b.educationInflation == null ? 0 : +b.educationInflation,
      returnBeforeCollege: +b.returnBeforeCollege,
      returnDuringCollege: b.returnDuringCollege === '' || b.returnDuringCollege == null ? 0 : +b.returnDuringCollege,
      stepUp: b.stepUp === '' || b.stepUp == null ? 0 : +b.stepUp,
    };
    if (!Object.values(f).every(Number.isFinite)) return { error: 'Please enter valid numeric values.' };
    if (f.currentAge < 0 || f.startAge < 0 || f.startAge < f.currentAge) return { error: 'College start age must be at least the child current age.' };
    if (f.duration < 1 || f.duration > 10) return { error: 'Course duration must be between 1 and 10 years.' };
    if (f.annualCostToday < 0 || f.existingFund < 0) return { error: 'Cost and fund values cannot be negative.' };
    if ([f.educationInflation, f.returnBeforeCollege, f.returnDuringCollege].some(v => v < 0 || v > 50)) return { error: 'Rates must be between 0 and 50%.' };
    return { value: f };
  }

  if (mode === 'purchase') {
    const f = {
      purchasePriceToday: +b.purchasePriceToday,
      downPaymentPct: b.downPaymentPct === '' || b.downPaymentPct == null ? 20 : +b.downPaymentPct,
      upfrontCostPct: b.upfrontCostPct === '' || b.upfrontCostPct == null ? 5 : +b.upfrontCostPct,
      years: +b.years,
      currentSavings: b.currentSavings === '' || b.currentSavings == null ? 0 : +b.currentSavings,
      returnRate: +b.returnRate,
      assetInflation: b.assetInflation === '' || b.assetInflation == null ? 0 : +b.assetInflation,
      stepUp: b.stepUp === '' || b.stepUp == null ? 0 : +b.stepUp,
      loanInterestRate: b.loanInterestRate === '' || b.loanInterestRate == null ? null : +b.loanInterestRate,
      loanTenureYears: b.loanTenureYears === '' || b.loanTenureYears == null ? null : +b.loanTenureYears,
    };
    if (!Object.values(f).every(v => v === null || Number.isFinite(v))) return { error: 'Please enter valid numeric values.' };
    if (f.purchasePriceToday < 0 || f.currentSavings < 0) return { error: 'Purchase and savings values cannot be negative.' };
    if (f.downPaymentPct < 0 || f.downPaymentPct > 100 || f.upfrontCostPct < 0 || f.upfrontCostPct > 100) return { error: 'Down-payment and upfront costs must be between 0 and 100%.' };
    if (f.downPaymentPct + f.upfrontCostPct > 100) return { error: 'Combined down-payment and upfront costs cannot exceed 100%.' };
    if (f.years < 0 || f.years > 100) return { error: 'Purchase period must be between 0 and 100 years.' };
    if ([f.returnRate, f.assetInflation].some(v => v < 0 || v > 50)) return { error: 'Rates must be between 0 and 50%.' };
    if (f.loanInterestRate != null && (f.loanInterestRate < 0 || f.loanInterestRate > 50)) return { error: 'Loan interest rate must be between 0 and 50%.' };
    if (f.loanTenureYears != null && (f.loanTenureYears <= 0 || f.loanTenureYears > 50)) return { error: 'Loan tenure must be between 1 and 50 years.' };
    return { value: f };
  }

  return { error: 'Unknown goal calculator mode.' };
}

function calculateGoal(mode, b) {
  if (mode === 'corpus') return calculateCorpus(b);
  if (mode === 'education') return calculateEducation(b);
  if (mode === 'purchase') return calculatePurchase(b);
  throw new Error('Unknown goal calculator mode.');
}

module.exports = { calculateGoal, validateGoal, monthlyRate, solveStartingPmt, projectSavings };
