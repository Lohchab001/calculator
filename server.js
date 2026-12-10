const express = require('express');
const path = require('path');
const { calculate, validate } = require('./calc');
const { calculateWealth, validateWealth } = require('./wealth');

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

const port = process.env.PORT || 3000;
app.listen(port, () => console.log(`Retirement calculator running at http://localhost:${port}`));
