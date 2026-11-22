require('dotenv').config();
const mongoose = require('mongoose');
const path = require('path');
const fs = require('fs');
const Report = require('../models/Report');

async function migrate() {
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    console.error('Error: MONGODB_URI is not defined in .env');
    process.exit(1);
  }

  console.log('Connecting to MongoDB...');
  await mongoose.connect(uri);
  console.log('Connected to MongoDB!');

  const reportsFilePath = path.join(__dirname, '..', 'data', 'reports.json');
  if (!fs.existsSync(reportsFilePath)) {
    console.log('No data/reports.json found.');
    process.exit(0);
  }

  const raw = fs.readFileSync(reportsFilePath, 'utf8').trim();
  const jsonReports = raw ? JSON.parse(raw) : [];

  console.log(`Found ${jsonReports.length} reports in data/reports.json.`);

  let inserted = 0;
  let updated = 0;

  for (const rep of jsonReports) {
    const existing = await Report.findOne({ id: rep.id });
    if (existing) {
      await Report.updateOne({ id: rep.id }, { $set: rep });
      updated++;
    } else {
      await Report.create(rep);
      inserted++;
    }
  }

  console.log(`Migration complete! Inserted: ${inserted}, Updated: ${updated}`);
  await mongoose.disconnect();
  process.exit(0);
}

migrate().catch(err => {
  console.error('Migration failed:', err);
  process.exit(1);
});
