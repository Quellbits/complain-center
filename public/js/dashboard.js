let complaints = [];
let filteredComplaints = [];
let currentSection = 'active'; // 'active' or 'closed'
let activeComplaint = null;

// DOM Elements
const complaintsContainer = document.getElementById('complaints-container');
const countActiveEl = document.getElementById('count-active');
const countClosedEl = document.getElementById('count-closed');
const searchInput = document.getElementById('dashboard-search');
const equipmentFilter = document.getElementById('filter-equipment');

// Metrics
const metricTotal = document.getElementById('metric-total');
const metricNew = document.getElementById('metric-new');
const metricProgress = document.getElementById('metric-progress');
const metricClosed = document.getElementById('metric-closed');

// Drawer Elements
const drawer = document.getElementById('detail-drawer');
const drawerOverlay = document.getElementById('drawer-overlay');
const drawerStatusBadge = document.getElementById('drawer-status-badge');
const drawerTitleSerial = document.getElementById('drawer-title-serial');
const workflowBtn = document.getElementById('btn-drawer-workflow');

// Initial Load
document.addEventListener('DOMContentLoaded', () => {
  fetchComplaints();

  // Search and Filter Listeners
  searchInput.addEventListener('input', applyFiltersAndRender);
  equipmentFilter.addEventListener('change', applyFiltersAndRender);
});

// Fetch complaints from Server
async function fetchComplaints() {
  try {
    const response = await fetch('/api/complaints');
    if (!response.ok) throw new Error('Failed to fetch complaints');
    complaints = await response.json();
    
    updateMetrics();
    populateEquipmentFilter();
    applyFiltersAndRender();
    
    // If drawer is open, refresh active complaint details
    if (activeComplaint && drawer.classList.contains('active')) {
      const refreshed = complaints.find(c => c.id === activeComplaint.id);
      if (refreshed) {
        populateDrawer(refreshed);
      }
    }
  } catch (error) {
    console.error('Error fetching complaints:', error);
    complaintsContainer.innerHTML = `
      <div class="empty-state">
        <div class="empty-state-icon">⚠️</div>
        <h3>Failed to load complaints. Please refresh page.</h3>
      </div>
    `;
  }
}

// Update Dashboard Counters
function updateMetrics() {
  const total = complaints.length;
  const newCount = complaints.filter(c => c.status === 'New').length;
  const progressCount = complaints.filter(c => c.status === 'In Progress').length;
  const closedCount = complaints.filter(c => c.status === 'Closed').length;

  metricTotal.textContent = total;
  metricNew.textContent = newCount;
  metricProgress.textContent = progressCount;
  metricClosed.textContent = closedCount;

  countActiveEl.textContent = newCount + progressCount;
  countClosedEl.textContent = closedCount;
}

// Populate Equipment Categories Filter
function populateEquipmentFilter() {
  const currentValue = equipmentFilter.value;
  const types = new Set(complaints.map(c => c.equipmentType.trim()).filter(Boolean));
  
  // Keep first option
  equipmentFilter.innerHTML = '<option value="all">All Equipment Types</option>';
  
  types.forEach(type => {
    const option = document.createElement('option');
    option.value = type;
    option.textContent = type;
    equipmentFilter.appendChild(option);
  });

  // Restore filter selection if it still exists
  if (types.has(currentValue)) {
    equipmentFilter.value = currentValue;
  }
}

// Switch between Active and Closed Sections
function switchSection(section) {
  currentSection = section;
  
  document.getElementById('tab-active').classList.toggle('active', section === 'active');
  document.getElementById('tab-closed').classList.toggle('active', section === 'closed');
  
  applyFiltersAndRender();
}

// Apply Filters and Search
function applyFiltersAndRender() {
  const query = searchInput.value.toLowerCase().trim();
  const equip = equipmentFilter.value;

  filteredComplaints = complaints.filter(c => {
    // Section match
    const matchesSection = currentSection === 'active' 
      ? (c.status === 'New' || c.status === 'In Progress')
      : (c.status === 'Closed');

    if (!matchesSection) return false;

    // Category filter match
    const matchesEquip = equip === 'all' || c.equipmentType === equip;
    if (!matchesEquip) return false;

    // Search query match
    if (query) {
      const matchesSerial = c.serialNumber.includes(query);
      const matchesCustomer = c.customerName.toLowerCase().includes(query);
      const matchesType = c.equipmentType.toLowerCase().includes(query);
      const matchesProblem = c.complaintProblem.toLowerCase().includes(query);
      return matchesSerial || matchesCustomer || matchesType || matchesProblem;
    }

    return true;
  });

  // Sort complaints chronologically: newer submissions first
  filteredComplaints.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

  renderComplaintsList();
}

// Render list items
function renderComplaintsList() {
  if (filteredComplaints.length === 0) {
    complaintsContainer.innerHTML = `
      <div class="empty-state">
        <div class="empty-state-icon">📂</div>
        <h3>No complaints found</h3>
        <p>No reports match your current filter selection.</p>
      </div>
    `;
    return;
  }

  complaintsContainer.innerHTML = '';
  filteredComplaints.forEach(c => {
    const card = document.createElement('div');
    card.className = 'complaint-card';
    card.onclick = () => openDrawer(c.id);

    // Format Date
    const dateObj = new Date(c.createdAt);
    const formattedDate = dateObj.toLocaleDateString('en-GB', {
      day: 'numeric',
      month: 'short',
      year: 'numeric'
    });

    let badgeClass = 'status-new';
    if (c.status === 'In Progress') badgeClass = 'status-progress';
    if (c.status === 'Closed') badgeClass = 'status-closed';

    const pulsingDot = c.status !== 'Closed' ? '<span class="pulsing-dot"></span>' : '';

    card.innerHTML = `
      <div class="card-header">
        <span class="card-serial">No. ${c.serialNumber}</span>
        <div style="display: flex; gap: 0.5rem; align-items: center;">
          <button class="card-download-btn" title="Download PDF" onclick="downloadDirectPDF(event, '${c.id}')">
            📥 PDF
          </button>
          <span class="badge ${badgeClass}">${pulsingDot}${c.status}</span>
        </div>
      </div>
      <div class="card-body">
        <h3>${c.equipmentType}</h3>
        <div class="card-desc">${c.complaintProblem}</div>
      </div>
      <div class="card-footer">
        <div class="card-meta-item">
          <span>🏥</span>
          <span>${c.customerName || 'N/A'}</span>
        </div>
        <div class="card-meta-item">
          <span>📅</span>
          <span>${formattedDate}</span>
        </div>
      </div>
    `;
    complaintsContainer.appendChild(card);
  });
}

// Open Detail Drawer
function openDrawer(id) {
  const complaint = complaints.find(c => c.id === id);
  if (!complaint) return;

  activeComplaint = complaint;
  
  // Set tab back to overview
  switchDrawerTab('overview');
  
  populateDrawer(complaint);

  // Show drawer
  drawer.classList.add('active');
  drawerOverlay.classList.add('active');
}

// Close Detail Drawer
function closeDrawer() {
  drawer.classList.remove('active');
  drawerOverlay.classList.remove('active');
  activeComplaint = null;
}

// Switch drawer content tabs
function switchDrawerTab(tab) {
  document.querySelectorAll('.drawer-tab-btn').forEach(btn => {
    btn.classList.toggle('active', btn.textContent.toLowerCase().includes(tab));
  });

  document.querySelectorAll('.drawer-tab-content').forEach(content => {
    content.classList.toggle('active', content.id === `tab-content-${tab}`);
  });
}

// Populate drawer form fields
function populateDrawer(c) {
  // Set basic IDs and badges
  document.getElementById('edit-id').value = c.id;
  document.getElementById('edit-status').value = c.status;
  drawerTitleSerial.textContent = `SERVICE REPORT # ${c.serialNumber}`;

  // Status badge style
  const pulsingDot = c.status !== 'Closed' ? '<span class="pulsing-dot"></span>' : '';
  drawerStatusBadge.innerHTML = `${pulsingDot}${c.status}`;
  drawerStatusBadge.className = 'badge';
  if (c.status === 'New') drawerStatusBadge.classList.add('status-new');
  if (c.status === 'In Progress') drawerStatusBadge.classList.add('status-progress');
  if (c.status === 'Closed') drawerStatusBadge.classList.add('status-closed');

  // Customer Details
  document.getElementById('edit-customerName').value = c.customerName || '';
  document.getElementById('edit-customerAddress').value = c.customerAddress || '';
  document.getElementById('edit-customerDepartment').value = c.customerDepartment || '';
  document.getElementById('edit-customerTel').value = c.customerTel || '';
  document.getElementById('edit-deliveryDateAfterService').value = c.deliveryDateAfterService ? c.deliveryDateAfterService.split('T')[0] : '';

  // Equipment Details
  document.getElementById('edit-equipmentType').value = c.equipmentType || '';
  document.getElementById('edit-equipmentModel').value = c.equipmentModel || '';
  document.getElementById('edit-equipmentSerial').value = c.equipmentSerial || '';
  document.getElementById('edit-equipmentMake').value = c.equipmentMake || '';
  document.getElementById('edit-equipmentWarrantyPeriod').value = c.equipmentWarrantyPeriod || '';

  // Service Log
  document.getElementById('edit-complaintProblem').value = c.complaintProblem || '';
  document.getElementById('edit-workDone').value = c.workDone || '';
  document.getElementById('edit-causesOfProblem').value = c.causesOfProblem || '';

  // Spare Parts Rows
  const partsContainer = document.getElementById('spare-parts-rows');
  partsContainer.innerHTML = '';
  if (c.spareParts && c.spareParts.length > 0) {
    c.spareParts.forEach(part => {
      addSparePartRow(part.name, part.quantity, part.serialNo, part.price);
    });
  }

  // Charges
  document.getElementById('edit-labourTime').value = c.labourTime || '';
  document.getElementById('edit-serviceCharges').value = c.serviceCharges || 0;
  document.getElementById('edit-partsCharges').value = c.partsCharges || 0;
  document.getElementById('edit-totalCharges').value = c.totalCharges || 0;

  // Warranties
  document.getElementById('edit-warrantyStartsOn').value = c.warrantyStartsOn ? c.warrantyStartsOn.split('T')[0] : '';
  document.getElementById('edit-warrantyExpiresOn').value = c.warrantyExpiresOn ? c.warrantyExpiresOn.split('T')[0] : '';

  // Signatures
  document.getElementById('edit-acknowledgmentName').value = c.acknowledgmentName || '';
  document.getElementById('edit-engineerName').value = c.engineerName || '';
  document.getElementById('edit-biomedicalName').value = c.biomedicalName || '';

  // Adjust workflow button state based on ticket status
  if (c.status === 'New') {
    workflowBtn.style.display = 'inline-flex';
    workflowBtn.textContent = 'Accept / Start Service';
    workflowBtn.className = 'btn-action btn-print'; // Grey/border style
  } else if (c.status === 'In Progress') {
    workflowBtn.style.display = 'inline-flex';
    workflowBtn.textContent = 'Close Ticket';
    workflowBtn.className = 'btn-action btn-close-ticket'; // Red/green theme
  } else if (c.status === 'Closed') {
    workflowBtn.style.display = 'inline-flex';
    workflowBtn.textContent = 'Reopen Ticket';
    workflowBtn.className = 'btn-action btn-print';
  }
}

// Add row to spare parts table
function addSparePartRow(name = '', qty = 1, serial = '', price = 0) {
  const tbody = document.getElementById('spare-parts-rows');
  const tr = document.createElement('tr');
  
  tr.innerHTML = `
    <td><input type="text" class="part-name" value="${name}" placeholder="Part Name" style="width: 100%;"></td>
    <td><input type="number" class="part-qty" value="${qty}" min="1" oninput="calculateTotalCharges()" style="width: 100%;"></td>
    <td><input type="text" class="part-serial" value="${serial}" placeholder="Serial" style="width: 100%;"></td>
    <td><input type="number" class="part-price" value="${price}" min="0" oninput="calculateTotalCharges()" style="width: 100%;"></td>
    <td><button type="button" class="btn-icon-danger" onclick="removeSparePartRow(this)">×</button></td>
  `;
  
  tbody.appendChild(tr);
  calculateTotalCharges();
}

// Remove row from spare parts table
function removeSparePartRow(button) {
  const row = button.closest('tr');
  row.remove();
  calculateTotalCharges();
}

// Calculate sum of charges in drawer
function calculateTotalCharges() {
  const tbody = document.getElementById('spare-parts-rows');
  const rows = tbody.querySelectorAll('tr');
  
  let partsTotal = 0;
  rows.forEach(row => {
    const qty = parseInt(row.querySelector('.part-qty').value, 10) || 0;
    const price = parseFloat(row.querySelector('.part-price').value) || 0;
    partsTotal += (qty * price);
  });

  const serviceCharges = parseFloat(document.getElementById('edit-serviceCharges').value) || 0;
  
  document.getElementById('edit-partsCharges').value = partsTotal;
  document.getElementById('edit-totalCharges').value = serviceCharges + partsTotal;
}

// Gather all inputs from drawer to construct JSON body
function getDrawerPayload() {
  // Spare parts serialization
  const spareParts = [];
  const rows = document.querySelectorAll('#spare-parts-rows tr');
  rows.forEach(row => {
    const name = row.querySelector('.part-name').value.trim();
    if (name) {
      spareParts.push({
        name,
        quantity: parseInt(row.querySelector('.part-qty').value, 10) || 1,
        serialNo: row.querySelector('.part-serial').value.trim(),
        price: parseFloat(row.querySelector('.part-price').value) || 0
      });
    }
  });

  return {
    customerName: document.getElementById('edit-customerName').value.trim(),
    customerAddress: document.getElementById('edit-customerAddress').value.trim(),
    customerDepartment: document.getElementById('edit-customerDepartment').value.trim(),
    customerTel: document.getElementById('edit-customerTel').value.trim(),
    deliveryDateAfterService: document.getElementById('edit-deliveryDateAfterService').value,

    equipmentType: document.getElementById('edit-equipmentType').value.trim(),
    equipmentModel: document.getElementById('edit-equipmentModel').value.trim(),
    equipmentSerial: document.getElementById('edit-equipmentSerial').value.trim(),
    equipmentMake: document.getElementById('edit-equipmentMake').value.trim(),
    equipmentWarrantyPeriod: document.getElementById('edit-equipmentWarrantyPeriod').value.trim(),

    complaintProblem: document.getElementById('edit-complaintProblem').value.trim(),
    workDone: document.getElementById('edit-workDone').value.trim(),
    causesOfProblem: document.getElementById('edit-causesOfProblem').value.trim(),
    
    spareParts,
    
    labourTime: document.getElementById('edit-labourTime').value.trim(),
    serviceCharges: parseFloat(document.getElementById('edit-serviceCharges').value) || 0,
    partsCharges: parseFloat(document.getElementById('edit-partsCharges').value) || 0,
    
    warrantyStartsOn: document.getElementById('edit-warrantyStartsOn').value,
    warrantyExpiresOn: document.getElementById('edit-warrantyExpiresOn').value,
    
    acknowledgmentName: document.getElementById('edit-acknowledgmentName').value.trim(),
    engineerName: document.getElementById('edit-engineerName').value.trim(),
    biomedicalName: document.getElementById('edit-biomedicalName').value.trim()
  };
}

// PUT request to save complaint edits
async function saveComplaint() {
  if (!activeComplaint) return;
  
  const payload = getDrawerPayload();
  const id = document.getElementById('edit-id').value;

  try {
    const response = await fetch(`/api/complaints/${id}`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(payload)
    });

    if (!response.ok) throw new Error('Failed to save complaint');
    
    alert('Changes saved successfully!');
    fetchComplaints(); // reload dashboard
  } catch (error) {
    console.error('Error saving complaint:', error);
    alert('Failed to save changes. Please try again.');
  }
}

// PATCH request to update workflow status
async function handleWorkflowAction() {
  if (!activeComplaint) return;

  let newStatus = '';
  if (activeComplaint.status === 'New') {
    newStatus = 'In Progress';
  } else if (activeComplaint.status === 'In Progress') {
    // Ask for confirmation before closing
    if (!confirm('Are you sure you want to close this ticket? It will move to the Closed archive.')) {
      return;
    }
    newStatus = 'Closed';
  } else if (activeComplaint.status === 'Closed') {
    newStatus = 'In Progress';
  }

  const id = activeComplaint.id;

  try {
    // Auto-save form contents first so details are not lost when status switches
    const payload = getDrawerPayload();
    await fetch(`/api/complaints/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });

    // Update Status
    const response = await fetch(`/api/complaints/${id}/status`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ status: newStatus })
    });

    if (!response.ok) throw new Error('Failed to update status');

    alert(`Ticket is now ${newStatus}`);
    
    // Refresh complaints and close/reload
    await fetchComplaints();
    
    // Re-open/update drawer UI with new status state
    const updated = complaints.find(c => c.id === id);
    if (updated) {
      populateDrawer(updated);
    }
  } catch (error) {
    console.error('Error in workflow action:', error);
    alert('Failed to update ticket status.');
  }
}

// Populate the print template from form fields
function populatePrintTemplate(c, payload) {
  // Use payload values if edited, otherwise fallback to saved values
  const data = { ...c, ...payload };

  // Set serial and basic textual inputs
  document.getElementById('print-serialNumber').textContent = data.serialNumber;
  document.getElementById('print-customerName').textContent = data.customerName || '';
  document.getElementById('print-customerAddress').textContent = data.customerAddress || '';
  document.getElementById('print-customerDepartment').textContent = data.customerDepartment || '';
  document.getElementById('print-customerTel').textContent = data.customerTel || '';
  
  // Format Date strings
  const formatDate = (dateStr) => {
    if (!dateStr) return '';
    return new Date(dateStr).toLocaleDateString('en-GB', {
      day: 'numeric',
      month: 'short',
      year: 'numeric'
    });
  };

  document.getElementById('print-deliveryDateAfterService').textContent = formatDate(data.deliveryDateAfterService);
  document.getElementById('print-equipmentType').textContent = data.equipmentType || '';
  document.getElementById('print-equipmentModel').textContent = data.equipmentModel || '';
  document.getElementById('print-equipmentSerial').textContent = data.equipmentSerial || '';
  document.getElementById('print-equipmentMake').textContent = data.equipmentMake || '';
  document.getElementById('print-equipmentWarrantyPeriod').textContent = data.equipmentWarrantyPeriod || '';

  document.getElementById('print-complaintProblem').innerHTML = (data.complaintProblem || '').replace(/\n/g, '<br>');
  document.getElementById('print-workDone').innerHTML = (data.workDone || '').replace(/\n/g, '<br>');
  document.getElementById('print-causesOfProblem').innerHTML = (data.causesOfProblem || '').replace(/\n/g, '<br>');

  // Spare Parts Table rendering
  const partsBody = document.getElementById('print-spareParts');
  partsBody.innerHTML = '';
  
  // Standardized to 3 rows to match styling and height of physical paper report
  const displayParts = [...(data.spareParts || [])];
  while (displayParts.length < 3) {
    displayParts.push({ name: '', quantity: '', serialNo: '', price: '' });
  }

  displayParts.forEach(part => {
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td style="height: 18px;">${part.name}</td>
      <td>${part.quantity}</td>
      <td>${part.serialNo}</td>
      <td>${part.price ? 'Rs. ' + part.price.toLocaleString() : ''}</td>
    `;
    partsBody.appendChild(tr);
  });

  // Billing & charges
  document.getElementById('print-labourTime').textContent = data.labourTime || '';
  document.getElementById('print-serviceCharges').textContent = data.serviceCharges ? 'Rs. ' + data.serviceCharges.toLocaleString() : '';
  document.getElementById('print-partsCharges').textContent = data.partsCharges ? 'Rs. ' + data.partsCharges.toLocaleString() : '';
  document.getElementById('print-totalCharges').textContent = data.totalCharges ? 'Rs. ' + data.totalCharges.toLocaleString() : '';

  document.getElementById('print-warrantyStartsOn').textContent = formatDate(data.warrantyStartsOn);
  document.getElementById('print-warrantyExpiresOn').textContent = formatDate(data.warrantyExpiresOn);

  // Authorizations
  document.getElementById('print-acknowledgmentName').textContent = data.acknowledgmentName || '';
  document.getElementById('print-engineerName').textContent = data.engineerName || '';
  document.getElementById('print-biomedicalName').textContent = data.biomedicalName || '';
}

// Trigger browser native print layout
function triggerPrint() {
  if (!activeComplaint) return;
  const payload = getDrawerPayload();
  populatePrintTemplate(activeComplaint, payload);
  
  window.print();
}

// Programmatic html2pdf export and download
function generatePDF() {
  if (!activeComplaint) return;
  
  const payload = getDrawerPayload();
  populatePrintTemplate(activeComplaint, payload);

  const element = document.getElementById('print-template');
  
  // Temporarily display template so html2pdf engine can render layout structures using our print styles
  element.classList.add('active-for-pdf');

  const opt = {
    margin:       [0, 0, 0, 0], // Margins are handled by .print-page padding in CSS
    filename:     `Service_Report_${activeComplaint.serialNumber}.pdf`,
    image:        { type: 'jpeg', quality: 0.98 },
    html2canvas:  { scale: 2, useCORS: true, logging: false },
    jsPDF:        { unit: 'mm', format: 'a4', orientation: 'portrait' }
  };

  html2pdf().from(element).set(opt).save()
    .then(() => {
      // Re-hide print container
      element.classList.remove('active-for-pdf');
    })
    .catch(err => {
      console.error('PDF Generation error:', err);
      element.classList.remove('active-for-pdf');
      alert('Could not export PDF. Please try again or use the browser Print option.');
    });
}

// Quick PDF download directly from card list
async function downloadDirectPDF(event, id) {
  event.stopPropagation(); // Avoid opening the drawer when clicking the download button
  const complaint = complaints.find(c => c.id === id);
  if (!complaint) return;

  // Populate print template using saved properties
  populatePrintTemplate(complaint, {});

  const element = document.getElementById('print-template');
  element.classList.add('active-for-pdf');

  const opt = {
    margin:       [0, 0, 0, 0],
    filename:     `Service_Report_${complaint.serialNumber}.pdf`,
    image:        { type: 'jpeg', quality: 0.98 },
    html2canvas:  { scale: 2, useCORS: true, logging: false },
    jsPDF:        { unit: 'mm', format: 'a4', orientation: 'portrait' }
  };

  try {
    await html2pdf().from(element).set(opt).save();
    element.classList.remove('active-for-pdf');
  } catch (err) {
    console.error('PDF Generation error:', err);
    element.classList.remove('active-for-pdf');
    alert('Failed to generate PDF. Please try again.');
  }
}

