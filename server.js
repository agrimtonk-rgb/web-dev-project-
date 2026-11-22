/**
 * ============================================================================
 * URJA SETU — BACKEND SERVER (server.js)
 * ============================================================================
 * An Express.js backend with MongoDB Atlas & Mongoose integration for
 * rural electricity outage reporting and analytics.
 * 
 * Workflow:
 * Receive request -> Validate input -> Calculate duration -> Save to MongoDB -> Respond
 */

// ----------------------------------------------------------------------------
// 1. IMPORTS, CONFIGURATION & DIRECTORY SETUP
// ----------------------------------------------------------------------------
require('dotenv').config();
const express = require('express');
const path = require('path');
const fs = require('fs');
const multer = require('multer');
const bcrypt = require('bcryptjs');
const { connectDB, getIsConnected } = require('./db');
const Report = require('./models/Report');
const User = require('./models/User');

const app = express();
const PORT = process.env.PORT || 3000;

// Storage paths
const DATA_DIR = path.join(__dirname, 'data');
const REPORTS_FILE = path.join(DATA_DIR, 'reports.json');
const USERS_FILE = path.join(DATA_DIR, 'users.json');
const UPLOADS_DIR = path.join(__dirname, 'uploads');

// Ensure data folder, JSON files, and uploads folder exist
if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
if (!fs.existsSync(REPORTS_FILE)) fs.writeFileSync(REPORTS_FILE, '[]', 'utf8');
if (!fs.existsSync(USERS_FILE)) fs.writeFileSync(USERS_FILE, '[]', 'utf8');
if (!fs.existsSync(UPLOADS_DIR)) fs.mkdirSync(UPLOADS_DIR, { recursive: true });

// Body parser middleware for JSON and URL-encoded requests
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Serve frontend HTML/CSS/JS and uploaded images
app.use(express.static(__dirname));
app.use('/uploads', express.static(UPLOADS_DIR));

// Configure Multer for optional photo evidence uploads (Max 5MB images only)
const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, UPLOADS_DIR),
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const safeName = `evidence-${Date.now()}-${Math.random().toString(36).substring(2, 7)}${ext}`;
    cb(null, safeName);
  }
});

const upload = multer({
  storage: storage,
  limits: { fileSize: 5 * 1024 * 1024 }, // 5 MB limit
  fileFilter: (req, file, cb) => {
    const allowedTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
    if (allowedTypes.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Only JPEG, PNG, WEBP, and GIF images are allowed.'));
    }
  }
});

// ----------------------------------------------------------------------------
// 2. STORAGE HELPER FUNCTIONS (JSON Fallback & Backup)
// ----------------------------------------------------------------------------

/**
 * Reads all outage reports from data/reports.json
 */
function readReports() {
  try {
    const rawData = fs.readFileSync(REPORTS_FILE, 'utf8').trim();
    return rawData ? JSON.parse(rawData) : [];
  } catch (error) {
    console.error('Error reading reports.json:', error.message);
    return [];
  }
}

/**
 * Saves all outage reports to data/reports.json
 */
function writeReports(reports) {
  try {
    fs.writeFileSync(REPORTS_FILE, JSON.stringify(reports, null, 2), 'utf8');
    return true;
  } catch (error) {
    console.error('Error saving reports.json:', error.message);
    return false;
  }
}

/**
 * Reads users from data/users.json (fallback storage)
 */
function readUsers() {
  try {
    const rawData = fs.readFileSync(USERS_FILE, 'utf8').trim();
    return rawData ? JSON.parse(rawData) : [];
  } catch (error) {
    console.error('Error reading users.json:', error.message);
    return [];
  }
}

/**
 * Saves users to data/users.json (fallback storage)
 */
function writeUsers(users) {
  try {
    fs.writeFileSync(USERS_FILE, JSON.stringify(users, null, 2), 'utf8');
    return true;
  } catch (error) {
    console.error('Error saving users.json:', error.message);
    return false;
  }
}

// ----------------------------------------------------------------------------
// 3. INPUT VALIDATION & DURATION CALCULATION
// ----------------------------------------------------------------------------

/**
 * Calculates outage duration in minutes.
 * Handles overnight outages crossing midnight (e.g., 23:30 to 01:30 = 120 mins).
 */
function calculateOutageDuration(startTime, endTime) {
  const [startHour, startMin] = startTime.split(':').map(Number);
  const [endHour, endMin] = endTime.split(':').map(Number);

  const startMinutes = startHour * 60 + startMin;
  const endMinutes = endHour * 60 + endMin;

  let duration = endMinutes - startMinutes;

  // If end time is earlier than start time, the outage continued past midnight
  if (duration < 0) {
    duration += 24 * 60; // Add 1440 minutes (24 hours)
  }

  return duration;
}

/**
 * Validates report fields. Returns an error message string or null if valid.
 */
function validateReportData(data) {
  const { villageName, contactNumber, outageDate, startTime, endTime, impactType, priority } = data;

  if (!villageName || !villageName.trim()) {
    return 'Village name is required and cannot be empty.';
  }
  if (villageName.trim().length > 100) {
    return 'Village name cannot exceed 100 characters.';
  }

  // Contact number is optional, but if entered must be 10 digits
  if (contactNumber && contactNumber.trim()) {
    if (!/^\d{10}$/.test(contactNumber.trim())) {
      return 'Contact number must be exactly 10 digits.';
    }
  }

  if (!outageDate) {
    return 'Outage date is required.';
  }

  // Prevent future dates
  const today = new Date().toISOString().split('T')[0];
  if (outageDate > today) {
    return 'Outage date cannot be in the future.';
  }

  const timeRegex = /^([01]\d|2[0-3]):([0-5]\d)$/;
  if (!startTime || !timeRegex.test(startTime)) {
    return 'Start time must be in HH:MM format.';
  }
  if (!endTime || !timeRegex.test(endTime)) {
    return 'End time must be in HH:MM format.';
  }
  if (startTime === endTime) {
    return 'Start time and end time cannot be identical.';
  }

  const allowedImpacts = ['farming', 'education', 'healthcare', 'household', 'business'];
  if (!allowedImpacts.includes(impactType)) {
    return 'Please select a valid impact category.';
  }

  const allowedPriorities = ['low', 'medium', 'high'];
  if (!allowedPriorities.includes(priority)) {
    return 'Please select a valid priority (low, medium, high).';
  }

  return null;
}

// ----------------------------------------------------------------------------
// 4. API ROUTES
// ----------------------------------------------------------------------------

/**
 * GET /api/reports — Retrieve all reports
 */
app.get('/api/reports', async (req, res) => {
  try {
    if (getIsConnected()) {
      const reports = await Report.find().sort({ createdAt: -1 });
      return res.json(reports);
    }
    const reports = readReports();
    return res.json(reports);
  } catch (error) {
    console.error('Error fetching reports:', error.message);
    const reports = readReports();
    return res.json(reports);
  }
});

/**
 * GET /api/reports/:id — Retrieve a single report by ID
 */
app.get('/api/reports/:id', async (req, res) => {
  try {
    if (getIsConnected()) {
      const report = await Report.findOne({ id: req.params.id });
      if (!report) {
        return res.status(404).json({ error: 'Outage report not found.' });
      }
      return res.json(report);
    }

    const reports = readReports();
    const report = reports.find(r => r.id === req.params.id);
    if (!report) {
      return res.status(404).json({ error: 'Outage report not found.' });
    }
    return res.json(report);
  } catch (error) {
    console.error('Error fetching report by ID:', error.message);
    return res.status(500).json({ error: 'Failed to retrieve report.' });
  }
});

/**
 * POST /api/reports — Validate and save a new outage report
 */
app.post('/api/reports', (req, res) => {
  upload.single('evidence')(req, res, async (uploadError) => {
    if (uploadError) {
      return res.status(400).json({ error: uploadError.message });
    }

    const { villageName, contactNumber, outageDate, startTime, endTime, impactType, priority, description } = req.body;

    // Validate inputs
    const error = validateReportData({ villageName, contactNumber, outageDate, startTime, endTime, impactType, priority });
    if (error) {
      // If a file was uploaded with invalid form data, delete it
      if (req.file) fs.unlink(req.file.path, () => {});
      return res.status(400).json({ error });
    }

    // Calculate duration in minutes (handles overnight outages)
    const durationMinutes = calculateOutageDuration(startTime, endTime);

    // Create unique ID e.g., URJA-MVO...
    const uniqueId = `URJA-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).substring(2, 6).toUpperCase()}`;

    const reportData = {
      id: uniqueId,
      villageName: villageName.trim(),
      contactNumber: contactNumber && contactNumber.trim() ? contactNumber.trim() : null,
      outageDate: outageDate.trim(),
      startTime: startTime.trim(),
      endTime: endTime.trim(),
      durationMinutes: durationMinutes,
      impactType: impactType.trim(),
      priority: priority.trim(),
      description: description && description.trim() ? description.trim() : '',
      evidenceFile: req.file ? `/uploads/${req.file.filename}` : null,
      status: 'Reported',
      createdAt: new Date().toISOString()
    };

    try {
      if (getIsConnected()) {
        const createdDoc = await Report.create(reportData);
        // Also keep JSON backup synced
        const diskReports = readReports();
        diskReports.unshift(reportData);
        writeReports(diskReports);

        return res.status(201).json({
          message: 'Outage report submitted successfully!',
          report: createdDoc
        });
      }

      // Fallback: Save report to JSON file
      const reports = readReports();
      reports.unshift(reportData);
      if (!writeReports(reports)) {
        return res.status(500).json({ error: 'Failed to write report to storage.' });
      }

      return res.status(201).json({
        message: 'Outage report submitted successfully!',
        report: reportData
      });
    } catch (dbError) {
      console.error('Error saving report:', dbError.message);
      // Fallback save to JSON
      const reports = readReports();
      reports.unshift(reportData);
      writeReports(reports);

      return res.status(201).json({
        message: 'Outage report submitted successfully (saved to local storage)!',
        report: reportData
      });
    }
  });
});

/**
 * PUT /api/reports/:id — Update full details of an existing report (Full CRUD)
 */
app.put('/api/reports/:id', async (req, res) => {
  const { villageName, contactNumber, outageDate, startTime, endTime, impactType, priority, description, status } = req.body;

  // Validate inputs
  const error = validateReportData({ villageName, contactNumber, outageDate, startTime, endTime, impactType, priority });
  if (error) {
    return res.status(400).json({ error });
  }

  if (status && !['Reported', 'Resolved'].includes(status)) {
    return res.status(400).json({ error: 'Status must be "Reported" or "Resolved".' });
  }

  const durationMinutes = calculateOutageDuration(startTime, endTime);
  const updatedAt = new Date().toISOString();

  const updateFields = {
    villageName: villageName.trim(),
    contactNumber: contactNumber && contactNumber.trim() ? contactNumber.trim() : null,
    outageDate: outageDate.trim(),
    startTime: startTime.trim(),
    endTime: endTime.trim(),
    durationMinutes: durationMinutes,
    impactType: impactType.trim(),
    priority: priority.trim(),
    description: description && description.trim() ? description.trim() : '',
    updatedAt: updatedAt
  };

  if (status) {
    updateFields.status = status;
  }

  try {
    if (getIsConnected()) {
      const updated = await Report.findOneAndUpdate(
        { id: req.params.id },
        { $set: updateFields },
        { new: true }
      );

      if (!updated) {
        return res.status(404).json({ error: 'Outage report not found.' });
      }

      // Sync local JSON backup
      const diskReports = readReports();
      const localRep = diskReports.find(r => r.id === req.params.id);
      if (localRep) {
        Object.assign(localRep, updateFields);
        writeReports(diskReports);
      }

      return res.json({ message: 'Outage report updated successfully!', report: updated });
    }

    // Fallback JSON mode
    const reports = readReports();
    const report = reports.find(r => r.id === req.params.id);
    if (!report) {
      return res.status(404).json({ error: 'Outage report not found.' });
    }

    Object.assign(report, updateFields);

    if (!writeReports(reports)) {
      return res.status(500).json({ error: 'Failed to update report in storage.' });
    }

    return res.json({ message: 'Outage report updated successfully!', report });
  } catch (dbErr) {
    console.error('Error updating report:', dbErr.message);
    return res.status(500).json({ error: 'Failed to update outage report.' });
  }
});

/**
 * PATCH /api/reports/:id/status — Toggle status between 'Reported' and 'Resolved'
 */
app.patch('/api/reports/:id/status', async (req, res) => {
  const { status } = req.body;
  if (!['Reported', 'Resolved'].includes(status)) {
    return res.status(400).json({ error: 'Status must be "Reported" or "Resolved".' });
  }

  const updatedAt = new Date().toISOString();

  try {
    if (getIsConnected()) {
      const updated = await Report.findOneAndUpdate(
        { id: req.params.id },
        { status: status, updatedAt: updatedAt },
        { new: true }
      );

      if (!updated) {
        return res.status(404).json({ error: 'Outage report not found.' });
      }

      // Sync local JSON backup
      const diskReports = readReports();
      const localRep = diskReports.find(r => r.id === req.params.id);
      if (localRep) {
        localRep.status = status;
        localRep.updatedAt = updatedAt;
        writeReports(diskReports);
      }

      return res.json({ message: `Report status updated to ${status}.`, report: updated });
    }

    const reports = readReports();
    const report = reports.find(r => r.id === req.params.id);
    if (!report) {
      return res.status(404).json({ error: 'Outage report not found.' });
    }

    report.status = status;
    report.updatedAt = updatedAt;

    if (!writeReports(reports)) {
      return res.status(500).json({ error: 'Failed to update report in storage.' });
    }

    return res.json({ message: `Report status updated to ${status}.`, report });
  } catch (error) {
    console.error('Error updating report status:', error.message);
    return res.status(500).json({ error: 'Failed to update report status.' });
  }
});

/**
 * DELETE /api/reports/:id — Delete a report and remove any uploaded evidence image
 */
app.delete('/api/reports/:id', async (req, res) => {
  try {
    if (getIsConnected()) {
      const report = await Report.findOne({ id: req.params.id });
      if (!report) {
        return res.status(404).json({ error: 'Outage report not found.' });
      }

      // If there was an uploaded evidence image, remove it from the uploads folder
      if (report.evidenceFile) {
        const filename = path.basename(report.evidenceFile);
        const filePath = path.join(UPLOADS_DIR, filename);
        if (fs.existsSync(filePath)) {
          fs.unlink(filePath, () => {});
        }
      }

      await Report.deleteOne({ id: req.params.id });

      // Sync local JSON backup
      const diskReports = readReports();
      const index = diskReports.findIndex(r => r.id === req.params.id);
      if (index !== -1) {
        diskReports.splice(index, 1);
        writeReports(diskReports);
      }

      return res.json({ message: 'Report deleted successfully.', id: req.params.id });
    }

    const reports = readReports();
    const index = reports.findIndex(r => r.id === req.params.id);

    if (index === -1) {
      return res.status(404).json({ error: 'Outage report not found.' });
    }

    const deletedReport = reports[index];

    // If there was an uploaded evidence image, remove it from the uploads folder
    if (deletedReport.evidenceFile) {
      const filename = path.basename(deletedReport.evidenceFile);
      const filePath = path.join(UPLOADS_DIR, filename);
      if (fs.existsSync(filePath)) {
        fs.unlink(filePath, () => {});
      }
    }

    // Remove from array and save
    reports.splice(index, 1);
    writeReports(reports);

    return res.json({ message: 'Report deleted successfully.', id: req.params.id });
  } catch (error) {
    console.error('Error deleting report:', error.message);
    return res.status(500).json({ error: 'Failed to delete report.' });
  }
});

// ----------------------------------------------------------------------------
// 4b. USER AUTHENTICATION ROUTES (MongoDB Atlas)
// ----------------------------------------------------------------------------

/**
 * POST /api/auth/signup — Register a new user in MongoDB Atlas
 */
app.post('/api/auth/signup', async (req, res) => {
  try {
    const { name, email, password, phone, village } = req.body;

    if (!name || !name.trim()) {
      return res.status(400).json({ error: 'Full name is required.' });
    }
    if (name.trim().length > 100) {
      return res.status(400).json({ error: 'Name cannot exceed 100 characters.' });
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!email || !emailRegex.test(email.trim())) {
      return res.status(400).json({ error: 'Please enter a valid email address.' });
    }

    if (!password || password.length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters long.' });
    }

    if (phone && phone.trim() && !/^\d{10}$/.test(phone.trim())) {
      return res.status(400).json({ error: 'Phone number must be exactly 10 digits.' });
    }

    const cleanEmail = email.toLowerCase().trim();
    const cleanName = name.trim();
    const cleanPhone = phone && phone.trim() ? phone.trim() : null;
    const cleanVillage = village && village.trim() ? village.trim() : null;

    if (getIsConnected()) {
      const existingUser = await User.findOne({ email: cleanEmail });
      if (existingUser) {
        return res.status(409).json({ error: 'An account with this email address already exists. Please sign in instead.' });
      }

      const newUser = new User({
        name: cleanName,
        email: cleanEmail,
        password: password,
        phone: cleanPhone,
        village: cleanVillage,
        role: 'citizen'
      });

      await newUser.save();

      // Keep local JSON backup updated
      const users = readUsers();
      users.push({
        id: newUser._id.toString(),
        name: cleanName,
        email: cleanEmail,
        phone: cleanPhone,
        village: cleanVillage,
        role: 'citizen',
        createdAt: newUser.createdAt
      });
      writeUsers(users);

      return res.status(201).json({
        message: 'Account created successfully! You can now sign in.',
        user: {
          id: newUser._id,
          name: newUser.name,
          email: newUser.email,
          phone: newUser.phone,
          village: newUser.village,
          role: newUser.role
        }
      });
    }

    // Fallback mode if Atlas is temporarily offline
    const users = readUsers();
    if (users.some(u => u.email === cleanEmail)) {
      return res.status(409).json({ error: 'An account with this email address already exists.' });
    }

    const hashedPassword = await bcrypt.hash(password, 10);
    const fallbackUser = {
      id: `USER-${Date.now().toString(36).toUpperCase()}`,
      name: cleanName,
      email: cleanEmail,
      password: hashedPassword,
      phone: cleanPhone,
      village: cleanVillage,
      role: 'citizen',
      createdAt: new Date().toISOString()
    };

    users.push(fallbackUser);
    writeUsers(users);

    const safeUser = { ...fallbackUser };
    delete safeUser.password;

    return res.status(201).json({
      message: 'Account created successfully! You can now sign in.',
      user: safeUser
    });
  } catch (error) {
    console.error('Sign up error:', error);
    return res.status(500).json({ error: 'Server error during registration. Please try again.' });
  }
});

/**
 * POST /api/auth/signin (or /api/auth/login) — Authenticate user
 */
const handleSignIn = async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !email.trim()) {
      return res.status(400).json({ error: 'Email address is required.' });
    }
    if (!password) {
      return res.status(400).json({ error: 'Password is required.' });
    }

    const cleanEmail = email.toLowerCase().trim();

    if (getIsConnected()) {
      const user = await User.findOne({ email: cleanEmail });
      if (!user) {
        return res.status(401).json({ error: 'Invalid email or password.' });
      }

      const isMatch = await user.comparePassword(password);
      if (!isMatch) {
        return res.status(401).json({ error: 'Invalid email or password.' });
      }

      return res.json({
        message: 'Sign in successful! Welcome back, ' + user.name + '.',
        user: {
          id: user._id,
          name: user.name,
          email: user.email,
          phone: user.phone,
          village: user.village,
          role: user.role
        }
      });
    }

    // Fallback mode
    const users = readUsers();
    const user = users.find(u => u.email === cleanEmail);
    if (!user) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    const safeUser = { ...user };
    delete safeUser.password;

    return res.json({
      message: 'Sign in successful! Welcome back, ' + user.name + '.',
      user: safeUser
    });
  } catch (error) {
    console.error('Sign in error:', error);
    return res.status(500).json({ error: 'Server error during sign in. Please try again.' });
  }
};

app.post('/api/auth/signin', handleSignIn);
app.post('/api/auth/login', handleSignIn);

/**
 * GET /api/auth/users — Retrieve user list (without passwords)
 */
app.get('/api/auth/users', async (req, res) => {
  try {
    if (getIsConnected()) {
      const users = await User.find().select('-password').sort({ createdAt: -1 });
      return res.json(users);
    }
    const users = readUsers().map(u => {
      const copy = { ...u };
      delete copy.password;
      return copy;
    });
    return res.json(users);
  } catch (error) {
    return res.status(500).json({ error: 'Failed to retrieve users.' });
  }
});

// ----------------------------------------------------------------------------
// 5. SERVER STARTUP & DATABASE CONNECTION
// ----------------------------------------------------------------------------
const server = app.listen(PORT, () => {
  console.log(`====================================================`);
  console.log(`⚡ Urja Setu Server running at http://localhost:${PORT}`);
  console.log(`📁 Local Storage Backup: ${REPORTS_FILE}`);
  console.log(`====================================================`);
});

server.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    console.error(`\n❌ [PORT CONFLICT] Port ${PORT} is already in use by another running server!`);
    console.error(`👉 Stop the existing server process before starting the debugger.\n`);
  } else {
    console.error('Server error:', err.message);
  }
});

// Connect to MongoDB Atlas (non-blocking so server is available immediately)
connectDB().then((connected) => {
  if (connected) {
    console.log(`🗄️  Database Status: Connected to MongoDB Atlas`);
  } else {
    console.log(`🗄️  Database Status: Running in Local Storage Fallback Mode`);
  }
});

module.exports = { app, server };
