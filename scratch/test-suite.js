/**
 * Urja Setu — Comprehensive Verification Test Suite
 * Tests all 8 sections (A through H) specified in the task requirements.
 */

const http = require('http');
const fs = require('fs');
const path = require('path');

function request(method, urlPath, body = null, headers = {}) {
  return new Promise((resolve, reject) => {
    const postData = body && typeof body === 'object' && !(body instanceof Buffer)
      ? JSON.stringify(body)
      : body;

    const reqHeaders = { ...headers };
    if (postData && typeof postData === 'string' && !reqHeaders['Content-Type']) {
      reqHeaders['Content-Type'] = 'application/json';
      reqHeaders['Content-Length'] = Buffer.byteLength(postData);
    }

    const req = http.request({
      hostname: 'localhost',
      port: 3000,
      path: urlPath,
      method: method,
      headers: reqHeaders
    }, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        try {
          resolve({ status: res.statusCode, data: JSON.parse(data), raw: data });
        } catch {
          resolve({ status: res.statusCode, raw: data });
        }
      });
    });

    req.on('error', reject);
    if (postData) req.write(postData);
    req.end();
  });
}

async function runAllTests() {
  console.log('====================================================');
  console.log('URJA SETU — COMPREHENSIVE REFACTORING TEST SUITE');
  console.log('====================================================');

  let passed = 0;
  let failed = 0;

  function assert(condition, name) {
    if (condition) {
      console.log(`  [PASS] ${name}`);
      passed++;
    } else {
      console.error(`  [FAIL] ${name}`);
      failed++;
    }
  }

  // --------------------------------------------------------------------------
  // TEST A: Website Pages and Static Assets Navigation
  // --------------------------------------------------------------------------
  console.log('\n--- Test A: Website Navigation & Page Availability ---');
  const pages = [
    '/',
    '/index.html',
    '/about.html',
    '/objectives.html',
    '/report.html',
    '/dashboard.html',
    '/reports.html',
    '/team.html',
    '/references.html',
    '/login.html',
    '/style.css',
    '/js/report.js',
    '/js/dashboard.js',
    '/js/reports.js',
    '/js/auth.js'
  ];

  for (const p of pages) {
    const res = await request('GET', p);
    assert(res.status === 200, `Page/Asset ${p} loads successfully (HTTP 200)`);
  }

  // --------------------------------------------------------------------------
  // TEST B: Form Validation
  // --------------------------------------------------------------------------
  console.log('\n--- Test B: Input Validation ---');
  const today = new Date().toISOString().split('T')[0];

  // Empty village
  const resEmptyVillage = await request('POST', '/api/reports', {
    villageName: '   ',
    outageDate: today,
    startTime: '10:00',
    endTime: '12:00',
    impactType: 'farming',
    priority: 'medium'
  });
  assert(resEmptyVillage.status === 400 && resEmptyVillage.data.error.includes('Village name'), 'Rejects empty village name');

  // Invalid contact (not 10 digits)
  const resBadContact = await request('POST', '/api/reports', {
    villageName: 'TestVillage',
    contactNumber: '12345',
    outageDate: today,
    startTime: '10:00',
    endTime: '12:00',
    impactType: 'farming',
    priority: 'medium'
  });
  assert(resBadContact.status === 400 && resBadContact.data.error.includes('10 digits'), 'Rejects invalid contact number');

  // Future date
  const resFutureDate = await request('POST', '/api/reports', {
    villageName: 'TestVillage',
    outageDate: '2099-12-31',
    startTime: '10:00',
    endTime: '12:00',
    impactType: 'farming',
    priority: 'medium'
  });
  assert(resFutureDate.status === 400 && resFutureDate.data.error.includes('future'), 'Rejects future outage date');

  // Identical start & end times
  const resEqualTimes = await request('POST', '/api/reports', {
    villageName: 'TestVillage',
    outageDate: today,
    startTime: '10:00',
    endTime: '10:00',
    impactType: 'farming',
    priority: 'medium'
  });
  assert(resEqualTimes.status === 400 && resEqualTimes.data.error.includes('identical'), 'Rejects identical start and end times');

  // --------------------------------------------------------------------------
  // TEST C: Outage Duration Calculation
  // --------------------------------------------------------------------------
  console.log('\n--- Test C: Outage Duration Calculation ---');

  // Normal outage: 10:00 to 12:00 = 120 mins
  const resNormal = await request('POST', '/api/reports', {
    villageName: 'DurTestNormal',
    outageDate: today,
    startTime: '10:00',
    endTime: '12:00',
    impactType: 'farming',
    priority: 'medium'
  });
  assert(resNormal.status === 201 && resNormal.data.report.durationMinutes === 120, 'Normal outage: 10:00 to 12:00 = 120 minutes');
  const normalId = resNormal.data.report.id;

  // Overnight outage: 23:30 to 01:30 = 120 mins
  const resOvernight = await request('POST', '/api/reports', {
    villageName: 'DurTestOvernight',
    outageDate: today,
    startTime: '23:30',
    endTime: '01:30',
    impactType: 'healthcare',
    priority: 'high'
  });
  assert(resOvernight.status === 201 && resOvernight.data.report.durationMinutes === 120, 'Overnight outage: 23:30 to 01:30 = 120 minutes');
  const overnightId = resOvernight.data.report.id;

  // Other ordinary outage: 08:15 to 11:45 = 210 mins (3 hrs 30 mins)
  const resCustom = await request('POST', '/api/reports', {
    villageName: 'DurTestCustom',
    outageDate: today,
    startTime: '08:15',
    endTime: '11:45',
    impactType: 'business',
    priority: 'low'
  });
  assert(resCustom.status === 201 && resCustom.data.report.durationMinutes === 210, 'Custom duration: 08:15 to 11:45 = 210 minutes');
  const customId = resCustom.data.report.id;

  // --------------------------------------------------------------------------
  // TEST D: Data Persistence & API
  // --------------------------------------------------------------------------
  console.log('\n--- Test D: Data Persistence & Storage ---');
  const reportsFile = path.join(__dirname, '..', 'data', 'reports.json');
  const diskData = JSON.parse(fs.readFileSync(reportsFile, 'utf8'));
  const foundNormal = diskData.find(r => r.id === normalId);
  const foundOvernight = diskData.find(r => r.id === overnightId);

  assert(Boolean(foundNormal && foundOvernight), 'New reports exist immediately in data/reports.json on disk');

  // --------------------------------------------------------------------------
  // TEST E: Dashboard & API Aggregation
  // --------------------------------------------------------------------------
  console.log('\n--- Test E: Dashboard Calculations & Reports Retrieval ---');
  const resAll = await request('GET', '/api/reports');
  assert(resAll.status === 200 && Array.isArray(resAll.data), 'GET /api/reports returns array of reports');
  assert(resAll.data.length >= 3, `Dataset contains ${resAll.data.length} reports`);

  const singleRes = await request('GET', `/api/reports/${normalId}`);
  assert(singleRes.status === 200 && singleRes.data.villageName === 'DurTestNormal', 'GET /api/reports/:id retrieves specific report');

  // --------------------------------------------------------------------------
  // TEST F: Updates (PUT & PATCH) and Safe Deletion
  // --------------------------------------------------------------------------
  console.log('\n--- Test F: Full CRUD Updates & Deletions ---');

  // PUT full update test
  const resPutUpdate = await request('PUT', `/api/reports/${normalId}`, {
    villageName: 'UpdatedVillageName',
    contactNumber: '9988776655',
    outageDate: today,
    startTime: '09:00',
    endTime: '12:30',
    impactType: 'healthcare',
    priority: 'high',
    status: 'Resolved',
    description: 'Updated through automated test'
  });
  assert(resPutUpdate.status === 200 && resPutUpdate.data.report.villageName === 'UpdatedVillageName' && resPutUpdate.data.report.durationMinutes === 210, 'PUT /api/reports/:id updates all fields and recalculates duration');

  // PUT validation check (reject invalid times)
  const resPutBad = await request('PUT', `/api/reports/${normalId}`, {
    villageName: 'UpdatedVillageName',
    outageDate: today,
    startTime: '10:00',
    endTime: '10:00',
    impactType: 'healthcare',
    priority: 'high'
  });
  assert(resPutBad.status === 400, 'PUT rejects invalid input (identical times)');

  // Update status to Resolved (PATCH)
  const resStatus = await request('PATCH', `/api/reports/${normalId}/status`, { status: 'Resolved' });
  assert(resStatus.status === 200 && resStatus.data.report.status === 'Resolved', 'PATCH updates status to Resolved');

  // Reject invalid status
  const resBadStatus = await request('PATCH', `/api/reports/${normalId}/status`, { status: 'UnknownStatus' });
  assert(resBadStatus.status === 400, 'PATCH rejects invalid status value');

  // Delete test report
  const resDel = await request('DELETE', `/api/reports/${normalId}`);
  assert(resDel.status === 200 && resDel.data.id === normalId, 'DELETE removes report successfully');

  // Clean up other test reports
  await request('DELETE', `/api/reports/${overnightId}`);
  await request('DELETE', `/api/reports/${customId}`);

  // Confirm deleted from file
  const updatedDiskData = JSON.parse(fs.readFileSync(reportsFile, 'utf8'));
  assert(!updatedDiskData.some(r => r.id === normalId), 'Deleted report is removed from data/reports.json on disk');

  // --------------------------------------------------------------------------
  // TEST G: Error Handling for Nonexistent ID
  // --------------------------------------------------------------------------
  console.log('\n--- Test G: Missing IDs & Error Responses ---');
  const res404 = await request('GET', '/api/reports/nonexistent-id-999');
  assert(res404.status === 404, 'GET nonexistent report ID returns HTTP 404');

  const resDel404 = await request('DELETE', '/api/reports/nonexistent-id-999');
  assert(resDel404.status === 404, 'DELETE nonexistent report ID returns HTTP 404');

  // --------------------------------------------------------------------------
  // TEST H: Authentication & MongoDB User Storage (Sign Up & Sign In)
  // --------------------------------------------------------------------------
  console.log('\n--- Test H: User Authentication (Sign Up & Sign In) ---');
  const testUserEmail = `citizen-${Date.now()}@test.org`;

  // 1. Rejects short password
  const resBadPw = await request('POST', '/api/auth/signup', {
    name: 'Test Citizen',
    email: testUserEmail,
    password: '123'
  });
  assert(resBadPw.status === 400 && resBadPw.data.error.includes('6 characters'), 'Sign up rejects passwords shorter than 6 chars');

  // 2. Successful registration in MongoDB
  const resSignUp = await request('POST', '/api/auth/signup', {
    name: 'Suresh Patel',
    email: testUserEmail,
    password: 'securePassword123',
    village: 'Kapriwas',
    phone: '9876543210'
  });
  assert(resSignUp.status === 201 && resSignUp.data.user.email === testUserEmail, 'POST /api/auth/signup registers user in MongoDB');

  // 3. Rejects duplicate email registration
  const resDup = await request('POST', '/api/auth/signup', {
    name: 'Another Person',
    email: testUserEmail,
    password: 'anotherPassword456'
  });
  assert(resDup.status === 409, 'POST /api/auth/signup rejects duplicate email');

  // 4. Rejects wrong password on sign in
  const resWrongPw = await request('POST', '/api/auth/signin', {
    email: testUserEmail,
    password: 'wrongPassword'
  });
  assert(resWrongPw.status === 401, 'POST /api/auth/signin rejects invalid password');

  // 5. Successful sign in
  const resSignIn = await request('POST', '/api/auth/signin', {
    email: testUserEmail,
    password: 'securePassword123'
  });
  assert(resSignIn.status === 200 && resSignIn.data.user.name === 'Suresh Patel', 'POST /api/auth/signin succeeds with valid credentials');

  // 6. Nonexistent email sign in
  const resNoSuchUser = await request('POST', '/api/auth/signin', {
    email: 'nonexistent-user-999@test.org',
    password: 'somePassword'
  });
  assert(resNoSuchUser.status === 401, 'POST /api/auth/signin rejects nonexistent email');

  console.log('\n====================================================');
  console.log(`TEST SUITE COMPLETE: ${passed} PASSED, ${failed} FAILED`);
  console.log('====================================================');
}

runAllTests().catch(console.error);
