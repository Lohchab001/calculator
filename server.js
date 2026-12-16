require('dotenv').config();
const aiRoutes = require('./routes/aiRoutes');
const express = require('express');
const path = require('path');
const { calculate, validate } = require('./calc');
const { calculateWealth, validateWealth } = require('./wealth');
const { calculateGoal, validateGoal } = require('./goals');
const { calculateLoan, validateLoan, calculateDebtPayoff, validateDebtPayoff } = require('./debt');
const { calculateGratuity, validateGratuity } = require('./gratuity');

const app = express();
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

app.post('/api/calculate', (req, res) => {
  const { error, value } = validate(req.body || {});
  if (error) return res.status(400).json({ error });
  res.json(calculate(value));
});

app.post('/api/wealth', (req, res) => {
  const { error, value } = validateWealth(req.body || {});
  if (error) return res.status(400).json({ error });
  res.json(calculateWealth(value));
});

app.post('/api/goals/:mode', (req, res) => {
  const { error, value } = validateGoal(req.params.mode, req.body || {});
  if (error) return res.status(400).json({ error });
  res.json(calculateGoal(req.params.mode, value));
});

app.post('/api/debt/loan', (req, res) => {
  const { error, value } = validateLoan(req.body || {});
  if (error) return res.status(400).json({ error });
  res.json(calculateLoan(value));
});

app.post('/api/debt/payoff', (req, res) => {
  const { error, value } = validateDebtPayoff(req.body || {});
  if (error) return res.status(400).json({ error });
  res.json(calculateDebtPayoff(value));
});

app.post('/api/gratuity', (req, res) => {
  const { error, value } = validateGratuity(req.body || {});
  if (error) return res.status(400).json({ error });
  res.json(calculateGratuity(value));
});

const port = process.env.PORT || 3000;
app.use('/api/ai', aiRoutes);

app.listen(port, () => console.log(`Retirement calculator running at http://localhost:${port}`));


