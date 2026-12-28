const API_BASE = 'http://localhost:5000/api';

async function runTest() {
  console.log('=== Testing Consultation End-to-End Workflow ===\n');

  // Step 1: Submit Booking via Public Intake
  console.log('1. Submitting public consultation booking request...');
  const bookingRes = await fetch(`${API_BASE}/intakes/public`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      kind: 'booking',
      name: 'Tsegaye Kebede',
      email: 'tsegaye.kebede@example.com',
      phone: '+1 202-555-0199',
      applicationType: 'GREEN_CARD',
      appointmentType: 'CONSULT',
      dateTime: new Date(Date.now() + 86400000 * 3).toISOString(),
      clientNote: 'Need counsel on adjustment of status through employment.',
    }),
  });

  const bookingData = await bookingRes.json();
  if (!bookingData.success) {
    throw new Error(`Booking failed: ${JSON.stringify(bookingData)}`);
  }

  const appointment = bookingData.data.appointment;
  console.log(`✓ Booking created: ID=${appointment.id}`);
  console.log(`  Reference Number: ${appointment.reference_number}`);
  console.log(`  Initial Status: ${appointment.status}`);
  console.log(`  Fee: $${appointment.consultation_fee}\n`);

  // Step 2: Attorney Accepts Appointment
  console.log('2. Attorney accepts booking request...');
  const acceptRes = await fetch(`${API_BASE}/appointments/${appointment.id}/accept`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
  });
  const acceptData = await acceptRes.json();
  if (!acceptData.success || acceptData.data.status !== 'ACCEPTED_PENDING_PAYMENT') {
    throw new Error(`Accept failed: ${JSON.stringify(acceptData)}`);
  }
  console.log(`✓ Appointment accepted. Status: ${acceptData.data.status}\n`);

  // Step 3: Client Checkout
  console.log('3. Client initializes checkout...');
  const checkoutRes = await fetch(`${API_BASE}/appointments/${appointment.id}/checkout`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
  });
  const checkoutData = await checkoutRes.json();
  if (!checkoutData.success || !checkoutData.checkoutUrl) {
    throw new Error(`Checkout failed: ${JSON.stringify(checkoutData)}`);
  }
  console.log(`✓ Checkout initiated: Invoice ID=${checkoutData.invoiceId}`);
  console.log(`  Checkout URL: ${checkoutData.checkoutUrl}\n`);

  // Step 4: Verify Payment & Provision Video Room
  console.log('4. Client completes payment and verifies...');
  const verifyRes = await fetch(`${API_BASE}/appointments/${appointment.id}/verify-payment`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      provider: 'STRIPE',
      transactionReference: checkoutData.transactionReference,
    }),
  });
  const verifyData = await verifyRes.json();
  if (!verifyData.success || verifyData.data.status !== 'CONFIRMED') {
    throw new Error(`Payment verification failed: ${JSON.stringify(verifyData)}`);
  }
  console.log(`✓ Payment verified! Status: ${verifyData.data.status}`);
  console.log(`  Payment Status: ${verifyData.data.paymentStatus}`);
  console.log(`  Meeting Link: ${verifyData.data.meetingLink}\n`);

  // Step 5: Propose Reschedule
  console.log('5. Client proposes new time slot...');
  const newDate = new Date(Date.now() + 86400000 * 5).toISOString();
  const reschedRes = await fetch(`${API_BASE}/appointments/${appointment.id}/reschedule`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      proposedDateTime: newDate,
      reason: 'Work schedule change',
      proposedBy: 'CLIENT',
    }),
  });
  const reschedData = await reschedRes.json();
  if (!reschedData.success || reschedData.data.status !== 'RESCHEDULE_PROPOSED') {
    throw new Error(`Reschedule proposal failed: ${JSON.stringify(reschedData)}`);
  }
  console.log(`✓ Reschedule proposed. Status: ${reschedData.data.status}`);
  console.log(`  Reschedule Count: ${reschedData.data.reschedule_count}\n`);

  // Step 6: Attorney Accepts Reschedule
  console.log('6. Attorney accepts rescheduled time...');
  const acceptReschedRes = await fetch(`${API_BASE}/appointments/${appointment.id}/reschedule/accept`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
  });
  const acceptReschedData = await acceptReschedRes.json();
  if (!acceptReschedData.success || acceptReschedData.data.status !== 'CONFIRMED') {
    throw new Error(`Accept reschedule failed: ${JSON.stringify(acceptReschedData)}`);
  }
  console.log(`✓ Reschedule confirmed! Status: ${acceptReschedData.data.status}\n`);

  // Step 7: Convert Consultation to Matter
  console.log('7. Consultation held -> Converting lead/consultation to retained active matter...');
  const convertRes = await fetch(`${API_BASE}/appointments/${appointment.id}/convert-to-matter`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      title: 'Tsegaye Kebede - EB-2 NIW Immigration Petition',
      caseType: 'GREEN_CARD',
      retainerAmount: 3500.0,
    }),
  });
  const convertData = await convertRes.json();
  if (!convertData.success || !convertData.data.matter) {
    throw new Error(`Convert to matter failed: ${JSON.stringify(convertData)}`);
  }
  console.log(`✓ Successfully converted to active matter!`);
  console.log(`  Client ID: ${convertData.data.client.id} (${convertData.data.client.full_name})`);
  console.log(`  Matter ID: ${convertData.data.matter.id} (${convertData.data.matter.title})`);
  console.log(`  Matter Stage: ${convertData.data.matter.stage}`);
  console.log(`  Appointment Final Status: ${convertData.data.appointment.status}`);

  console.log('\n🎉 ALL 7 CONSULTATION WORKFLOW STEPS PASSED SUCCESSFULLY!');
}

runTest().catch((err) => {
  console.error('\n❌ Test Error:', err);
  process.exit(1);
});
