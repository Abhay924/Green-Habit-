-- Kanpur Pilot Master Data Seed

INSERT INTO roles (name, description) VALUES
  ('citizen', 'Standard citizen participant'),
  ('verifier', 'Authorized human habit & evidence reviewer'),
  ('org_admin', 'Organization & ESG administrator'),
  ('municipal_officer', 'Ward/City civic issue resolution officer'),
  ('national_admin', 'National platform administrator')
ON CONFLICT (name) DO NOTHING;

INSERT INTO countries (iso_code, name) VALUES ('IND', 'India') ON CONFLICT DO NOTHING;

INSERT INTO states (country_id, code, name)
SELECT id, 'UP', 'Uttar Pradesh' FROM countries WHERE iso_code = 'IND'
ON CONFLICT DO NOTHING;

INSERT INTO districts (state_id, code, name)
SELECT id, 'UP-KNP', 'Kanpur Nagar' FROM states WHERE code = 'UP'
ON CONFLICT DO NOTHING;

INSERT INTO cities (district_id, code, name)
SELECT id, 'KNP', 'Kanpur' FROM districts WHERE code = 'UP-KNP'
ON CONFLICT DO NOTHING;

INSERT INTO wards (city_id, ward_number, name)
SELECT id, 'W-01', 'Mandhana' FROM cities WHERE code = 'KNP'
UNION ALL
SELECT id, 'W-12', 'Swaroop Nagar' FROM cities WHERE code = 'KNP'
UNION ALL
SELECT id, 'W-24', 'Kakadeo' FROM cities WHERE code = 'KNP'
UNION ALL
SELECT id, 'W-45', 'Civil Lines' FROM cities WHERE code = 'KNP'
ON CONFLICT DO NOTHING;

INSERT INTO habit_categories (code, name) VALUES
  ('TREE_PLANTATION', 'Tree Plantation & Care'),
  ('WASTE_SEGREGATION', 'Waste Segregation & Recycling'),
  ('PUBLIC_TRANSIT', 'Low-Carbon Commute'),
  ('WATER_CONSERVATION', 'Water Conservation'),
  ('ENERGY_SAVING', 'Clean Energy & Conservation')
ON CONFLICT DO NOTHING;

INSERT INTO impact_factors (activity_type, metric, factor, unit, formula, geographic_scope, source_reference, version) VALUES
  ('TREE_PLANTATION', 'co2_kg_annual_est', 21.7700, 'kg_co2e', 'quantity * 21.77 (mature native sapling est.)', 'IN-UP', 'MoEFCC / IPCC LULUCF Reference', 'v1.0'),
  ('WASTE_SEGREGATION', 'co2_kg', 0.7200, 'kg_co2e', 'kg_segregated * 0.72', 'IN', 'CPCB Municipal Solid Waste Factors', 'v1.0'),
  ('PUBLIC_TRANSIT', 'co2_kg', 0.1450, 'kg_co2e', 'km_traveled * 0.145 (vs petrol 2W/car avg)', 'IN', 'India GHG Program Transport v2', 'v1.0'),
  ('WATER_CONSERVATION', 'water_litres', 45.0000, 'litres', 'actions * 45L average saved', 'IN', 'Jal Shakti Conservation Benchmark', 'v1.0'),
  ('ENERGY_SAVING', 'co2_kg', 0.8200, 'kg_co2e', 'kwh_saved * 0.82 (CEA India Grid Factor)', 'IN', 'Central Electricity Authority India CO2 Baseline', 'v1.0')
ON CONFLICT DO NOTHING;

INSERT INTO reward_catalog (code, name, description, coin_price, stock) VALUES
  ('KANPUR_METRO_50', 'Kanpur Metro ₹50 Travel Credit', 'Redeemable at Kanpur Metro stations', 500, 1000),
  ('NATIVE_SAPLING_SPONSOR', 'Sponsor a Native Neem Sapling', 'Planted & geotagged in Kanpur green belt', 200, 5000),
  ('ECO_COTTON_TOTE', 'Green Habit Organic Cotton Tote', 'Zero-plastic reusable market bag', 350, 500),
  ('MUNICIPAL_VERIFIED_BADGE', 'Verified Green Citizen Certificate', 'Official downloadable & verifiable impact certificate', 100, 99999)
ON CONFLICT DO NOTHING;
