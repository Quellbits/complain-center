const express = require('express');
const fs = require('fs');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;
const DATA_DIR = path.join(__dirname, 'data');
const DATA_FILE = path.join(DATA_DIR, 'complaints.json');

// Middleware
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// Ensure data directory and file exist
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}
if (!fs.existsSync(DATA_FILE)) {
  fs.writeFileSync(DATA_FILE, JSON.stringify([], null, 2), 'utf8');
}

// Helper to read complaints
function readComplaints() {
  try {
    const data = fs.readFileSync(DATA_FILE, 'utf8');
    return JSON.parse(data);
  } catch (error) {
    console.error('Error reading complaints file:', error);
    return [];
  }
}

// Helper to write complaints
function writeComplaints(complaints) {
  try {
    fs.writeFileSync(DATA_FILE, JSON.stringify(complaints, null, 2), 'utf8');
    return true;
  } catch (error) {
    console.error('Error writing complaints file:', error);
    return false;
  }
}

// Helper to generate sequential 6-digit serial number
function generateSerialNumber(complaints) {
  const START_SERIAL = 1467;
  if (complaints.length === 0) {
    return String(START_SERIAL).padStart(6, '0');
  }

  // Find max serial number in existing complaints
  let maxSerial = START_SERIAL - 1;
  complaints.forEach(c => {
    const num = parseInt(c.serialNumber, 10);
    if (!isNaN(num) && num > maxSerial) {
      maxSerial = num;
    }
  });

  return String(maxSerial + 1).padStart(6, '0');
}

// API Endpoints

// Get all complaints
app.get('/api/complaints', (req, res) => {
  const complaints = readComplaints();
  res.json(complaints);
});

// Get a single complaint by ID
app.get('/api/complaints/:id', (req, res) => {
  const complaints = readComplaints();
  const complaint = complaints.find(c => c.id === req.params.id);
  if (!complaint) {
    return res.status(404).json({ error: 'Complaint not found' });
  }
  res.json(complaint);
});

// Create a new complaint (public portal submission)
app.post('/api/complaints', (req, res) => {
  const complaints = readComplaints();
  
  const {
    customerName,
    customerAddress,
    customerDepartment,
    customerTel,
    equipmentType,
    equipmentModel,
    equipmentSerial,
    equipmentMake,
    equipmentWarrantyPeriod,
    complaintProblem
  } = req.body;

  if (!customerName || !equipmentType || !complaintProblem) {
    return res.status(400).json({ error: 'Customer Name, Equipment Type, and Complaint Problem are required.' });
  }

  const serialNo = generateSerialNumber(complaints);
  const now = new Date().toISOString();

  const newComplaint = {
    id: `bms-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    serialNumber: serialNo,
    customerName: customerName || '',
    customerAddress: customerAddress || '',
    customerDepartment: customerDepartment || '',
    customerTel: customerTel || '',
    deliveryDateAfterService: '',

    equipmentType: equipmentType || '',
    equipmentModel: equipmentModel || '',
    equipmentSerial: equipmentSerial || '',
    equipmentMake: equipmentMake || '',
    equipmentWarrantyPeriod: equipmentWarrantyPeriod || '',

    complaintProblem: complaintProblem || '',
    
    // Server-initialized fields (to be filled by technician on dashboard)
    workDone: '',
    causesOfProblem: '',
    spareParts: [],
    
    labourTime: '',
    serviceCharges: 0,
    partsCharges: 0,
    totalCharges: 0,
    
    warrantyStartsOn: '',
    warrantyExpiresOn: '',
    
    acknowledgmentName: '',
    engineerName: '',
    biomedicalName: '',

    status: 'New', // 'New', 'In Progress', 'Closed'
    createdAt: now,
    updatedAt: now
  };

  complaints.push(newComplaint);
  if (writeComplaints(complaints)) {
    res.status(201).json(newComplaint);
  } else {
    res.status(500).json({ error: 'Failed to save complaint' });
  }
});

// Update an entire complaint (technician dashboard edit)
app.put('/api/complaints/:id', (req, res) => {
  const complaints = readComplaints();
  const index = complaints.findIndex(c => c.id === req.params.id);

  if (index === -1) {
    return res.status(404).json({ error: 'Complaint not found' });
  }

  const existing = complaints[index];
  const now = new Date().toISOString();

  // Validate and parse numerical inputs safely
  const serviceCharges = parseFloat(req.body.serviceCharges) || 0;
  const partsCharges = parseFloat(req.body.partsCharges) || 0;
  const totalCharges = serviceCharges + partsCharges;

  const updatedComplaint = {
    ...existing,
    ...req.body,
    // Ensure read-only properties remain unchanged
    id: existing.id,
    serialNumber: existing.serialNumber,
    createdAt: existing.createdAt,
    // Calculate total charges dynamically
    serviceCharges,
    partsCharges,
    totalCharges,
    updatedAt: now
  };

  complaints[index] = updatedComplaint;
  if (writeComplaints(complaints)) {
    res.json(updatedComplaint);
  } else {
    res.status(500).json({ error: 'Failed to update complaint' });
  }
});

// Update only the status of a complaint
app.patch('/api/complaints/:id/status', (req, res) => {
  const complaints = readComplaints();
  const index = complaints.findIndex(c => c.id === req.params.id);

  if (index === -1) {
    return res.status(404).json({ error: 'Complaint not found' });
  }

  const { status } = req.body;
  if (!['New', 'In Progress', 'Closed'].includes(status)) {
    return res.status(400).json({ error: 'Invalid status value' });
  }

  complaints[index].status = status;
  complaints[index].updatedAt = new Date().toISOString();

  if (writeComplaints(complaints)) {
    res.json(complaints[index]);
  } else {
    res.status(500).json({ error: 'Failed to update status' });
  }
});

// Start Server
app.listen(PORT, () => {
  console.log(`Server is running on http://localhost:${PORT}`);
});
