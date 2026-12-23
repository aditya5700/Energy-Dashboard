// Demo tenants and their sites. Generation is modelled from real weather at each location; consumption is a synthetic load profile.
// kwp = installed solar capacity. baseLoadKwh = typical daily load. coolingKwhPerDegC = extra load per degree above 24 C.
// alertThresholdKwh = default high-consumption alert level, set near each site's 85th-percentile day.

const DEMO_TENANT = { slug: 'demo', name: 'Demo Energy Co' };

const DEMO_SITES = [
  { name: 'Residential rooftop', city: 'Mumbai', latitude: 19.076, longitude: 72.8777, kwp: 7, baseLoadKwh: 14, coolingKwhPerDegC: 0.9, alertThresholdKwh: 21 },
  { name: 'Small commercial unit', city: 'Pune', latitude: 18.5204, longitude: 73.8567, kwp: 20, baseLoadKwh: 62, coolingKwhPerDegC: 2.6, alertThresholdKwh: 80 },
  { name: 'Agricultural pumping site', city: 'Jaipur', latitude: 26.9124, longitude: 75.7873, kwp: 12, baseLoadKwh: 30, coolingKwhPerDegC: 1.1, alertThresholdKwh: 39 },
];

// A second customer, used to show that tenants cannot see each other's data.
const SECOND_TENANT = {
  tenant: { slug: 'sunrise', name: 'Sunrise Facilities' },
  admin: { username: 'sunrise.admin', password: 'Sunrise-2026!' },
  sites: [
    { name: 'Warehouse roof', city: 'Chennai', latitude: 13.0827, longitude: 80.2707, kwp: 25, baseLoadKwh: 70, coolingKwhPerDegC: 3, alertThresholdKwh: 90 },
    { name: 'Retail park carport', city: 'Ahmedabad', latitude: 23.0225, longitude: 72.5714, kwp: 15, baseLoadKwh: 45, coolingKwhPerDegC: 2, alertThresholdKwh: 58 },
  ],
};

module.exports = { DEMO_TENANT, DEMO_SITES, SECOND_TENANT };
