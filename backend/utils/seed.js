const dotenv = require('dotenv');
const connectDB = require('../config/db');
const User = require('../models/User');
const Appointment = require('../models/Appointment');
const VisitNote = require('../models/VisitNote');
const AuditLog = require('../models/AuditLog');

dotenv.config();

async function seed() {
  await connectDB();

  await Promise.all([
    User.deleteMany({}),
    Appointment.deleteMany({}),
    VisitNote.deleteMany({}),
    AuditLog.deleteMany({}),
  ]);

  const frontDesk = await User.create({
    name: 'Priya Sharma',
    email: 'desk@clinic.com',
    password: 'Password123!',
    role: 'front_desk',
  });

  const drVerma = await User.create({
    name: 'Dr. Rohan Verma',
    email: 'rohan@clinic.com',
    password: 'Password123!',
    role: 'provider',
    specialty: 'Physical Therapy',
  });

  const drNair = await User.create({
    name: 'Dr. Meera Nair',
    email: 'meera@clinic.com',
    password: 'Password123!',
    role: 'provider',
    specialty: 'Sports Rehabilitation',
  });

  const now = new Date();
  const formatDate = (d) => d.toISOString().split('T')[0];

  const today = new Date(now);
  const tomorrow = new Date(now);
  tomorrow.setDate(today.getDate() + 1);
  const yesterday = new Date(now);
  yesterday.setDate(today.getDate() - 1);

  // 1. Appointment within 45 mins in Requested state (triggers 1h unconfirmed alert)
  const in45Min = new Date(now.getTime() + 45 * 60 * 1000);
  const urgentTime = `${String(in45Min.getHours()).padStart(2, '0')}:${String(in45Min.getMinutes()).padStart(2, '0')}`;
  const urgentAppt = await Appointment.create({
    provider: drVerma._id,
    date: formatDate(in45Min),
    startTime: urgentTime,
    durationMinutes: 30,
    scheduledAt: in45Min,
    isBooked: true,
    status: 'Requested',
    patientName: 'Aarav Mehta',
    patientPhone: '9876543210',
    reasonForVisit: 'Lower back stiffness evaluation',
  });

  // 2. Appointment in 6 hours in Requested state (triggers 24h unconfirmed alert)
  const in6Hours = new Date(now.getTime() + 6 * 60 * 60 * 1000);
  const sixHrTime = `${String(in6Hours.getHours()).padStart(2, '0')}:${String(in6Hours.getMinutes()).padStart(2, '0')}`;
  const warnAppt = await Appointment.create({
    provider: drNair._id,
    supportingProviders: [drVerma._id],
    date: formatDate(in6Hours),
    startTime: sixHrTime,
    durationMinutes: 45,
    scheduledAt: in6Hours,
    isBooked: true,
    status: 'Requested',
    patientName: 'Sneha Kapoor',
    patientPhone: '9123456780',
    reasonForVisit: 'Post-ACL surgery gait assessment',
  });

  // 3. Today Confirmed & Checked In appointments
  const checkedInAppt = await Appointment.create({
    provider: drVerma._id,
    date: formatDate(today),
    startTime: '10:00',
    durationMinutes: 30,
    scheduledAt: new Date(`${formatDate(today)}T10:00:00`),
    isBooked: true,
    status: 'Checked In',
    patientName: 'Vikram Singh',
    patientPhone: '9988776655',
    reasonForVisit: 'Shoulder mobility session',
  });

  const confirmedAppt = await Appointment.create({
    provider: drNair._id,
    date: formatDate(tomorrow),
    startTime: '11:00',
    durationMinutes: 30,
    scheduledAt: new Date(`${formatDate(tomorrow)}T11:00:00`),
    isBooked: true,
    status: 'Confirmed',
    patientName: 'Ananya Joshi',
    patientPhone: '9811223344',
    reasonForVisit: 'Cervical neck pain follow-up',
  });

  // 4. Open unbooked slots for today & tomorrow
  await Appointment.create([
    {
      provider: drVerma._id,
      date: formatDate(today),
      startTime: '16:00',
      durationMinutes: 30,
      scheduledAt: new Date(`${formatDate(today)}T16:00:00`),
      isBooked: false,
      status: 'Open',
    },
    {
      provider: drNair._id,
      date: formatDate(tomorrow),
      startTime: '14:00',
      durationMinutes: 45,
      scheduledAt: new Date(`${formatDate(tomorrow)}T14:00:00`),
      isBooked: false,
      status: 'Open',
    },
  ]);

  // 5. Historical Completed & No Show appointments over past 6 weeks for Dashboard chart
  for (let w = 0; w < 6; w++) {
    const pastDate = new Date(now);
    pastDate.setDate(now.getDate() - (w * 7 + 2));
    const dStr = formatDate(pastDate);

    const completed = await Appointment.create({
      provider: w % 2 === 0 ? drVerma._id : drNair._id,
      date: dStr,
      startTime: '09:30',
      durationMinutes: 30,
      scheduledAt: new Date(`${dStr}T09:30:00`),
      isBooked: true,
      status: 'Completed',
      patientName: `Patient Completed W${w + 1}`,
      reasonForVisit: 'Routine physiotherapy',
    });

    await VisitNote.create({
      appointment: completed._id,
      author: completed.provider,
      content: 'Patient showed 15% improvement in range of motion. Assigned home stretching protocol.',
    });

    if (w % 2 === 0) {
      await Appointment.create({
        provider: drVerma._id,
        date: dStr,
        startTime: '15:00',
        durationMinutes: 30,
        scheduledAt: new Date(`${dStr}T15:00:00`),
        isBooked: true,
        status: 'No Show',
        patientName: `Patient NoShow W${w + 1}`,
        reasonForVisit: 'Knee rehab follow-up',
      });
    }
  }

  // Initial audit trail entries
  await AuditLog.create([
    {
      appointment: urgentAppt._id,
      actor: frontDesk._id,
      actionType: 'BOOKED',
      oldValue: 'Open',
      newValue: 'Requested',
      details: 'Booked for Aarav Mehta',
    },
    {
      appointment: warnAppt._id,
      actor: frontDesk._id,
      actionType: 'SUPPORTING_PROVIDER_ADDED',
      newValue: 'Dr. Rohan Verma',
      details: 'Added Dr. Rohan Verma as supporting provider',
    },
    {
      appointment: checkedInAppt._id,
      actor: frontDesk._id,
      actionType: 'STATUS_CHANGED',
      oldValue: 'Confirmed',
      newValue: 'Checked In',
      details: 'Patient arrived at front desk',
    },
  ]);

  console.log('Seed completed successfully!');
  console.log('Front Desk Login: desk@clinic.com / Password123!');
  console.log('Provider 1 Login: rohan@clinic.com / Password123!');
  console.log('Provider 2 Login: meera@clinic.com / Password123!');
  process.exit(0);
}

seed().catch((err) => {
  console.error(err);
  process.exit(1);
});
