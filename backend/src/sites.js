// Demo sites. Generation is modelled from real weather at each location; consumption is a synthetic load profile.
// kwp = installed solar capacity. baseLoadKwh = typical daily load. coolingKwhPerDegC = extra load per degree above 24 C.
// alertThresholdKwh = default high-consumption alert level, set near each site's 85th-percentile day.
module.exports = [
  {
    id: 'site-1', name: 'Residential rooftop', city: 'Mumbai',
    latitude: 19.076, longitude: 72.8777, kwp: 7, baseLoadKwh: 14, coolingKwhPerDegC: 0.9, alertThresholdKwh: 21,
  },
  {
    id: 'site-2', name: 'Small commercial unit', city: 'Pune',
    latitude: 18.5204, longitude: 73.8567, kwp: 20, baseLoadKwh: 62, coolingKwhPerDegC: 2.6, alertThresholdKwh: 80,
  },
  {
    id: 'site-3', name: 'Agricultural pumping site', city: 'Jaipur',
    latitude: 26.9124, longitude: 75.7873, kwp: 12, baseLoadKwh: 30, coolingKwhPerDegC: 1.1, alertThresholdKwh: 39,
  },
];
