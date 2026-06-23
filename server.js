require('dotenv').config();
const express = require('express');
const { Pool } = require('pg');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// Database Connection Pool
const connectionString = process.env.DATABASE_URL;
const pool = new Pool({
  connectionString,
  // Enable SSL connection for Supabase/Render hosting securely
  ssl: connectionString && connectionString.includes('supabase') ? { rejectUnauthorized: false } : false
});

// Database Table Schema Setup
const createTableQuery = `
  CREATE TABLE IF NOT EXISTS complaints (
    id VARCHAR(100) PRIMARY KEY,
    serial_number VARCHAR(20) UNIQUE NOT NULL,
    customer_name VARCHAR(255) NOT NULL,
    customer_address TEXT,
    customer_department VARCHAR(255),
    customer_tel VARCHAR(100),
    delivery_date_after_service TIMESTAMP,
    equipment_type VARCHAR(255) NOT NULL,
    equipment_model VARCHAR(255),
    equipment_serial VARCHAR(255),
    equipment_make VARCHAR(255),
    equipment_warranty_period VARCHAR(255),
    complaint_problem TEXT,
    work_done TEXT,
    causes_of_problem TEXT,
    spare_parts JSONB DEFAULT '[]'::jsonb,
    labour_time VARCHAR(100),
    service_charges NUMERIC(12,2) DEFAULT 0,
    parts_charges NUMERIC(12,2) DEFAULT 0,
    total_charges NUMERIC(12,2) DEFAULT 0,
    warranty_starts_on TIMESTAMP,
    warranty_expires_on TIMESTAMP,
    acknowledgment_name VARCHAR(255),
    engineer_name VARCHAR(255),
    biomedical_name VARCHAR(255),
    status VARCHAR(50) DEFAULT 'New',
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
  );
`;

// Initialize Database Table on Startup
async function initDb() {
  if (!connectionString) {
    console.warn('WARNING: DATABASE_URL environment variable is not defined. SQL queries will fail.');
    return;
  }
  try {
    const client = await pool.connect();
    await client.query(createTableQuery);
    console.log('Database tables verified/created successfully.');
    client.release();
  } catch (err) {
    console.error('CRITICAL: Failed to verify/create database schema:', err);
  }
}
initDb();

// Helper to map snake_case Database Rows to camelCase JSON API Responses
function mapDbToResponse(row) {
  if (!row) return null;
  return {
    id: row.id,
    serialNumber: row.serial_number,
    customerName: row.customer_name,
    customerAddress: row.customer_address,
    customerDepartment: row.customer_department,
    customerTel: row.customer_tel,
    deliveryDateAfterService: row.delivery_date_after_service,
    equipmentType: row.equipment_type,
    equipmentModel: row.equipment_model,
    equipmentSerial: row.equipment_serial,
    equipmentMake: row.equipment_make,
    equipmentWarrantyPeriod: row.equipment_warranty_period,
    complaintProblem: row.complaint_problem,
    workDone: row.work_done,
    causesOfProblem: row.causes_of_problem,
    spareParts: typeof row.spare_parts === 'string' ? JSON.parse(row.spare_parts) : (row.spare_parts || []),
    labourTime: row.labour_time,
    serviceCharges: parseFloat(row.service_charges) || 0,
    partsCharges: parseFloat(row.parts_charges) || 0,
    totalCharges: parseFloat(row.total_charges) || 0,
    warrantyStartsOn: row.warranty_starts_on,
    warrantyExpiresOn: row.warranty_expires_on,
    acknowledgmentName: row.acknowledgment_name,
    engineerName: row.engineer_name,
    biomedicalName: row.biomedical_name,
    status: row.status,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

// Helper to generate sequential 6-digit serial number
async function generateSerialNumber() {
  const START_SERIAL = 1467;
  try {
    const res = await pool.query('SELECT serial_number FROM complaints');
    if (res.rows.length === 0) {
      return String(START_SERIAL).padStart(6, '0');
    }

    let maxSerial = START_SERIAL - 1;
    res.rows.forEach(row => {
      const num = parseInt(row.serial_number, 10);
      if (!isNaN(num) && num > maxSerial) {
        maxSerial = num;
      }
    });

    return String(maxSerial + 1).padStart(6, '0');
  } catch (err) {
    console.error('Error generating serial number in database:', err);
    // Safe timestamp-based fallback to avoid database constraints blocking submissions
    return String(Date.now()).slice(-6);
  }
}

// API Endpoints

// Get all complaints
app.get('/api/complaints', async (req, res) => {
  if (!connectionString) {
    return res.status(500).json({ error: 'Supabase database is not configured. Add DATABASE_URL to your environment.' });
  }
  try {
    const result = await pool.query('SELECT * FROM complaints');
    const mapped = result.rows.map(mapDbToResponse);
    res.json(mapped);
  } catch (error) {
    console.error('Error fetching complaints from DB:', error);
    res.status(500).json({ error: 'Failed to fetch complaints' });
  }
});

// Get a single complaint by ID
app.get('/api/complaints/:id', async (req, res) => {
  if (!connectionString) {
    return res.status(500).json({ error: 'Supabase database is not configured.' });
  }
  try {
    const result = await pool.query('SELECT * FROM complaints WHERE id = $1', [req.params.id]);
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Complaint not found' });
    }
    res.json(mapDbToResponse(result.rows[0]));
  } catch (error) {
    console.error('Error fetching complaint details from DB:', error);
    res.status(500).json({ error: 'Failed to fetch complaint details' });
  }
});

// Create a new complaint (public portal submission)
app.post('/api/complaints', async (req, res) => {
  if (!connectionString) {
    return res.status(500).json({ error: 'Supabase database is not configured.' });
  }
  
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

  try {
    const serialNo = await generateSerialNumber();
    const id = `bms-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
    const now = new Date().toISOString();

    const insertQuery = `
      INSERT INTO complaints (
        id, serial_number, customer_name, customer_address, customer_department, customer_tel,
        equipment_type, equipment_model, equipment_serial, equipment_make, equipment_warranty_period,
        complaint_problem, status, created_at, updated_at
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)
      RETURNING *
    `;

    const values = [
      id, serialNo, customerName, customerAddress || '', customerDepartment || '', customerTel || '',
      equipmentType, equipmentModel || '', equipmentSerial || '', equipmentMake || '', equipmentWarrantyPeriod || '',
      complaintProblem, 'New', now, now
    ];

    const result = await pool.query(insertQuery, values);
    res.status(201).json(mapDbToResponse(result.rows[0]));
  } catch (error) {
    console.error('Error saving complaint to DB:', error);
    res.status(500).json({ error: 'Failed to save complaint' });
  }
});

// Update an entire complaint (technician dashboard edit)
app.put('/api/complaints/:id', async (req, res) => {
  if (!connectionString) {
    return res.status(500).json({ error: 'Supabase database is not configured.' });
  }
  
  const { id } = req.params;
  const {
    customerName,
    customerAddress,
    customerDepartment,
    customerTel,
    deliveryDateAfterService,
    equipmentType,
    equipmentModel,
    equipmentSerial,
    equipmentMake,
    equipmentWarrantyPeriod,
    complaintProblem,
    workDone,
    causesOfProblem,
    spareParts,
    labourTime,
    serviceCharges,
    partsCharges,
    warrantyStartsOn,
    warrantyExpiresOn,
    acknowledgmentName,
    engineerName,
    biomedicalName
  } = req.body;

  try {
    // Check if ticket exists
    const checkRes = await pool.query('SELECT * FROM complaints WHERE id = $1', [id]);
    if (checkRes.rows.length === 0) {
      return res.status(404).json({ error: 'Complaint not found' });
    }

    const now = new Date().toISOString();
    const serviceVal = parseFloat(serviceCharges) || 0;
    const partsVal = parseFloat(partsCharges) || 0;
    const totalVal = serviceVal + partsVal;

    // Helper to safely format empty inputs to SQL NULLs
    const parseDate = (val) => val && val.trim() !== '' ? val : null;

    const updateQuery = `
      UPDATE complaints SET
        customer_name = $1, customer_address = $2, customer_department = $3, customer_tel = $4,
        delivery_date_after_service = $5, equipment_type = $6, equipment_model = $7,
        equipment_serial = $8, equipment_make = $9, equipment_warranty_period = $10,
        complaint_problem = $11, work_done = $12, causes_of_problem = $13,
        spare_parts = $14, labour_time = $15, service_charges = $16,
        parts_charges = $17, total_charges = $18, warranty_starts_on = $19,
        warranty_expires_on = $20, acknowledgment_name = $21, engineer_name = $22,
        biomedical_name = $23, updated_at = $24
      WHERE id = $25
      RETURNING *
    `;

    const values = [
      customerName || '', customerAddress || '', customerDepartment || '', customerTel || '',
      parseDate(deliveryDateAfterService), equipmentType || '', equipmentModel || '',
      equipmentSerial || '', equipmentMake || '', equipmentWarrantyPeriod || '',
      complaintProblem || '', workDone || '', causesOfProblem || '',
      JSON.stringify(spareParts || []), labourTime || '', serviceVal,
      partsVal, totalVal, parseDate(warrantyStartsOn),
      parseDate(warrantyExpiresOn), acknowledgmentName || '', engineerName || '',
      biomedicalName || '', now, id
    ];

    const result = await pool.query(updateQuery, values);
    res.json(mapDbToResponse(result.rows[0]));
  } catch (error) {
    console.error('Error updating complaint in DB:', error);
    res.status(500).json({ error: 'Failed to update complaint' });
  }
});

// Update only the status of a complaint
app.patch('/api/complaints/:id/status', async (req, res) => {
  if (!connectionString) {
    return res.status(500).json({ error: 'Supabase database is not configured.' });
  }
  
  const { id } = req.params;
  const { status } = req.body;

  if (!['New', 'In Progress', 'Closed'].includes(status)) {
    return res.status(400).json({ error: 'Invalid status value' });
  }

  try {
    const checkRes = await pool.query('SELECT * FROM complaints WHERE id = $1', [id]);
    if (checkRes.rows.length === 0) {
      return res.status(404).json({ error: 'Complaint not found' });
    }

    const now = new Date().toISOString();
    const result = await pool.query(
      'UPDATE complaints SET status = $1, updated_at = $2 WHERE id = $3 RETURNING *',
      [status, now, id]
    );

    res.json(mapDbToResponse(result.rows[0]));
  } catch (error) {
    console.error('Error updating status in DB:', error);
    res.status(500).json({ error: 'Failed to update status' });
  }
});

// Start Server
app.listen(PORT, () => {
  console.log(`Server is running on http://localhost:${PORT}`);
});
