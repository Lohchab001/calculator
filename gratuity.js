const TAX_EXEMPTION_CEILING = 2000000;
const PROJECTION_END_YEAR = 30;

function effectiveYears(years, coverage) {
  const completedYears = Math.floor(years);
  if (coverage === 'covered' && years - completedYears > 0.5) return completedYears + 1;
  return completedYears;
}

function estimate(monthlySalary, years, coverage) {
  const yearsCounted = effectiveYears(years, coverage);
  const denominator = coverage === 'covered' ? 26 : 30;
  return {
    yearsCounted,
    amount: monthlySalary * (15 / denominator) * yearsCounted,
  };
}

function calculateGratuity({ monthlySalary, yearsOfService, coverage, annualIncrement = 0 }) {
  const current = estimate(monthlySalary, yearsOfService, coverage);
  const schedule = [];

  for (let year = 5; year <= PROJECTION_END_YEAR; year++) {
    const salary = monthlySalary * Math.pow(1 + annualIncrement / 100, Math.max(0, year - yearsOfService));
    const projection = estimate(salary, year, coverage);
    schedule.push({
      year,
      monthlySalary: salary,
      yearsCounted: projection.yearsCounted,
      gratuity: projection.amount,
    });
  }

  const fmt = value => new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 }).format(Math.round(value));
  const covered = coverage === 'covered';
  const denominator = covered ? 26 : 30;
  const rule = covered
    ? 'For covered employment, a fraction of service greater than 6 months is rounded up; 6 months or less is rounded down.'
    : 'For employment not covered by the Act, only completed full years are counted; partial years are ignored.';

  return {
    monthlySalary,
    yearsOfService,
    coverage,
    yearsCounted: current.yearsCounted,
    gratuity: current.amount,
    eligible: yearsOfService >= 5,
    taxExemptPortion: Math.min(current.amount, TAX_EXEMPTION_CEILING),
    potentiallyTaxableExcess: Math.max(0, current.amount - TAX_EXEMPTION_CEILING),
    taxExemptionCeiling: TAX_EXEMPTION_CEILING,
    annualIncrement,
    schedule,
    steps: [
      {
        title: 'Salary base',
        summary: `The estimate uses your last drawn monthly Basic Pay + DA of ₹${fmt(monthlySalary)}.`,
        description: 'Enter the monthly amount, not annual salary. Variable pay and other components are not included in this estimate.',
      },
      {
        title: 'Service years and formula',
        summary: `The estimate counts ${current.yearsCounted} ${current.yearsCounted === 1 ? 'year' : 'years'} and applies the ${covered ? '15/26' : '15/30'} factor.`,
        description: `${rule} The estimate is monthly salary × 15 ÷ ${denominator} × years counted.`,
      },
      {
        title: 'Eligibility and tax context',
        summary: yearsOfService >= 5
          ? 'You have reached the general 5-year continuous-service threshold.'
          : 'The amount is a projection; you are below the general 5-year continuous-service threshold.',
        description: 'The 5-year rule has exceptions, including death or disablement, and legal eligibility depends on the applicable facts and rules. The ₹20,00,000 tax-exemption comparison is illustrative; tax treatment can depend on the applicable tax regime and rules.',
      },
    ],
  };
}

function validateGratuity(body) {
  const number = (value, fallback) => value === '' || value == null ? fallback : Number(value);
  const values = {
    monthlySalary: number(body.monthlySalary, NaN),
    yearsOfService: number(body.yearsOfService, NaN),
    coverage: body.coverage || 'covered',
    annualIncrement: number(body.annualIncrement, 0),
  };
  for (const [key, value] of Object.entries(values)) {
    if (key !== 'coverage' && !Number.isFinite(value)) return { error: `Enter a valid number for ${key}.` };
  }
  if (values.monthlySalary <= 0 || values.monthlySalary > 1000000000) return { error: 'Monthly salary must be greater than 0 and no more than ₹1,00,00,00,000.' };
  if (values.yearsOfService < 0 || values.yearsOfService > 60) return { error: 'Continuous service must be between 0 and 60 years.' };
  if (values.annualIncrement < 0 || values.annualIncrement > 100) return { error: 'Annual salary increment must be between 0 and 100%.' };
  if (!['covered', 'uncovered'].includes(values.coverage)) return { error: 'Choose a valid employer coverage status.' };
  return { value: values };
}

module.exports = { calculateGratuity, validateGratuity, effectiveYears, TAX_EXEMPTION_CEILING };
