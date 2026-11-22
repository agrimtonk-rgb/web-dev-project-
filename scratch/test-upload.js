const fs = require('fs');
const path = require('path');

// Test submitting a report with a real image file using FormData
async function testFileUpload() {
  console.log('Testing multipart file upload to POST /api/reports...');

  // Create a 1x1 png test image buffer
  const samplePngBase64 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
  const testImagePath = path.join(__dirname, 'test-proof.png');
  fs.writeFileSync(testImagePath, Buffer.from(samplePngBase64, 'base64'));

  const formData = new FormData();
  formData.append('villageName', 'Bhadroli');
  formData.append('contactNumber', '9812345678');
  formData.append('outageDate', new Date().toISOString().split('T')[0]);
  formData.append('startTime', '08:00');
  formData.append('endTime', '11:15');
  formData.append('impactType', 'business');
  formData.append('priority', 'medium');
  formData.append('description', 'Grain mill and welding workshops stopped working.');

  const fileBlob = new Blob([fs.readFileSync(testImagePath)], { type: 'image/png' });
  formData.append('evidence', fileBlob, 'bhadroli-cut.png');

  const res = await fetch('http://localhost:3000/api/reports', {
    method: 'POST',
    body: formData
  });

  const json = await res.json();
  console.log('Upload response status:', res.status);
  console.log('Saved report with evidence:', json.report);

  if (json.report && json.report.evidenceFile) {
    const uploadedFilePath = path.join(__dirname, '..', json.report.evidenceFile);
    console.log('Uploaded file exists on disk:', fs.existsSync(uploadedFilePath));

    // Test deleting this report and ensuring evidence file is cleaned up
    console.log('Testing deletion of report and evidence file cleanup...');
    const delRes = await fetch(`http://localhost:3000/api/reports/${json.report.id}`, { method: 'DELETE' });
    const delJson = await delRes.json();
    console.log('Delete status:', delRes.status, delJson);
    console.log('File deleted from disk:', !fs.existsSync(uploadedFilePath));
  }

  // Clean up scratch image
  if (fs.existsSync(testImagePath)) fs.unlinkSync(testImagePath);
}

testFileUpload().catch(console.error);
