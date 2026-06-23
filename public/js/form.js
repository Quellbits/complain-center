document.addEventListener('DOMContentLoaded', () => {
  const form = document.getElementById('complaint-form');
  const formContainer = document.getElementById('form-container');
  const successContainer = document.getElementById('success-container');
  const displaySerialNo = document.getElementById('display-serial-no');

  // Submit Handler
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    
    // Reset any previous validation styling
    const inputs = form.querySelectorAll('input[required], textarea[required]');
    let isValid = true;
    let firstInvalid = null;

    inputs.forEach(input => {
      if (!input.value.trim()) {
        input.style.borderColor = 'var(--color-critical)';
        input.style.boxShadow = '0 0 10px rgba(239, 68, 68, 0.25)';
        isValid = false;
        if (!firstInvalid) firstInvalid = input;
      } else {
        input.style.borderColor = 'var(--glass-border)';
        input.style.boxShadow = 'none';
      }
    });

    if (!isValid) {
      if (firstInvalid) firstInvalid.focus();
      return;
    }

    // Build payload
    const formData = new FormData(form);
    const payload = {};
    formData.forEach((value, key) => {
      payload[key] = value;
    });

    try {
      const response = await fetch('/api/complaints', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(payload)
      });

      if (!response.ok) {
        throw new Error('Failed to submit complaint');
      }

      const newComplaint = await response.json();
      
      // Update UI with serial number
      displaySerialNo.textContent = newComplaint.serialNumber;
      
      // Animate transition
      formContainer.style.opacity = '0';
      setTimeout(() => {
        formContainer.style.display = 'none';
        successContainer.style.display = 'block';
        successContainer.style.opacity = '0';
        setTimeout(() => {
          successContainer.style.opacity = '1';
          successContainer.scrollIntoView({ behavior: 'smooth' });
        }, 50);
      }, 300);

    } catch (error) {
      console.error('Error submitting form:', error);
      alert('There was a problem submitting your request. Please try again.');
    }
  });

  // Real-time validation style resets
  form.querySelectorAll('input, textarea').forEach(input => {
    input.addEventListener('input', () => {
      if (input.value.trim()) {
        input.style.borderColor = 'var(--glass-border)';
        input.style.boxShadow = 'none';
      }
    });
  });
});

// Reset form for raising a new complaint
function resetForm() {
  const form = document.getElementById('complaint-form');
  const formContainer = document.getElementById('form-container');
  const successContainer = document.getElementById('success-container');
  
  form.reset();
  
  // Reset all style outlines
  form.querySelectorAll('input, textarea').forEach(input => {
    input.style.borderColor = 'var(--glass-border)';
    input.style.boxShadow = 'none';
  });

  successContainer.style.opacity = '0';
  setTimeout(() => {
    successContainer.style.display = 'none';
    formContainer.style.display = 'block';
    formContainer.style.opacity = '0';
    setTimeout(() => {
      formContainer.style.opacity = '1';
      formContainer.scrollIntoView({ behavior: 'smooth' });
    }, 50);
  }, 300);
}
