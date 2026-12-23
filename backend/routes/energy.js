const express = require('express');
const router = express.Router();
const { readData } = require('../utils/jsonHandler');

// Return merged generation and consumption for a user by month
router.get('/:userId/month', async (req, res) => {
  const userId = parseInt(req.params.userId, 10);
  const d = await readData();
  // Merge generation and consumption by date for the user
  const result = d.energy_consumption
    .filter(e => e.user_id === userId)
    .map(e => ({
      date: e.date,
      consumption_kwh: e.consumption_kwh,
      generation_kwh: (d.energy_generation.find(g => g.date === e.date) || {}).generation_kwh || 0
    }));
  res.json(result);
});

// Return merged generation and consumption for a user by week
router.get('/:userId/week', async (req, res) => {
  const userId = parseInt(req.params.userId, 10);
  const d = await readData();
  // Mock: filter last 7 days for the user
  const weekDates = d.energy_consumption
    .filter(e => e.user_id === userId)
    .slice(-7);
  const result = weekDates.map(e => ({
    date: e.date,
    consumption_kwh: e.consumption_kwh,
    generation_kwh: (d.energy_generation.find(g => g.date === e.date) || {}).generation_kwh || 0
  }));
  res.json(result);
});

// Return merged generation and consumption for a user by year
router.get('/:userId/year', async (req, res) => {
  const userId = parseInt(req.params.userId, 10);
  const d = await readData();
  // Mock: filter last 12 months for the user
  const yearDates = d.energy_consumption
    .filter(e => e.user_id === userId)
    .slice(-12);
  const result = yearDates.map(e => ({
    date: e.date,
    consumption_kwh: e.consumption_kwh,
    generation_kwh: (d.energy_generation.find(g => g.date === e.date) || {}).generation_kwh || 0
  }));
  res.json(result);
});

module.exports = router;
