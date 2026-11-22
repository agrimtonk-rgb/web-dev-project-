require('dotenv').config();
const mongoose = require('mongoose');
const path = require('path');
const fs = require('fs');

let isConnected = false;

/**
 * Connects to MongoDB Atlas using Mongoose.
 * Automatically seeds existing JSON reports if the collection is empty.
 */
async function connectDB() {
  const uri = process.env.MONGODB_URI;

  if (!uri) {
    console.warn('⚠️ [MongoDB] MONGODB_URI is not set in environment or .env file.');
    console.warn('📁 [MongoDB] Falling back to local data/reports.json storage.');
    return false;
  }

  try {
    console.log('🔄 [MongoDB] Connecting to MongoDB Atlas...');
    await mongoose.connect(uri, {
      serverSelectionTimeoutMS: 5000,
      connectTimeoutMS: 5000
    });

    isConnected = true;
    console.log('✅ [MongoDB] Connected successfully to MongoDB Atlas!');

    // Automatically check if migration/seeding is needed
    await seedExistingDataIfEmpty();

    return true;
  } catch (error) {
    isConnected = false;
    console.error('❌ [MongoDB] Connection error:', error.message);
    if (error.message.includes('SSL alert') || error.message.includes('whitelist') || error.message.includes('buffering timed out')) {
      console.warn('----------------------------------------------------');
      console.warn('📌 IMPORTANT: MongoDB Atlas Network Access (IP Whitelist)');
      console.warn('If you see SSL/TLS alert errors or connection timeouts:');
      console.warn('1. Open your MongoDB Atlas dashboard (https://cloud.mongodb.com)');
      console.warn('2. Navigate to "Network Access" under Security.');
      console.warn('3. Click "Add IP Address" -> choose "Allow Access From Anywhere" (0.0.0.0/0) or add your current IP.');
      console.warn('4. Wait 1-2 minutes for the rule to apply and restart the server.');
      console.warn('----------------------------------------------------');
    }
    console.warn('📁 [MongoDB] Operating in fallback mode (using data/reports.json) until Atlas network access is whitelisted.');
    return false;
  }
}

/**
 * Seeds MongoDB from data/reports.json if the Report collection is currently empty
 */
async function seedExistingDataIfEmpty() {
  try {
    const Report = require('./models/Report');
    const count = await Report.countDocuments();
    if (count === 0) {
      const reportsFilePath = path.join(__dirname, 'data', 'reports.json');
      if (fs.existsSync(reportsFilePath)) {
        const raw = fs.readFileSync(reportsFilePath, 'utf8').trim();
        if (raw) {
          const reports = JSON.parse(raw);
          if (Array.isArray(reports) && reports.length > 0) {
            console.log(`📦 [MongoDB] Seeding ${reports.length} initial reports from data/reports.json to MongoDB...`);
            await Report.insertMany(reports, { ordered: false });
            console.log('✅ [MongoDB] Data seeding complete!');
          }
        }
      }
    }
  } catch (err) {
    console.warn('⚠️ [MongoDB] Auto-seeding notice:', err.message);
  }
}

function getIsConnected() {
  return isConnected && mongoose.connection.readyState === 1;
}

module.exports = {
  connectDB,
  getIsConnected
};
