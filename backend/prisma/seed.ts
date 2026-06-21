import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  console.log('🌱 Seeding database…');

  // ── Tenants ──────────────────────────────────────────────────────────────────

  const gym = await prisma.tenant.upsert({
    where: { slug: 'apex-athletics' },
    update: {},
    create: {
      id:                'apex-athletics',
      name:              'Apex Athletics',
      slug:              'apex-athletics',
      timezone:          'America/New_York',
      workingHoursStart: '05:30',
      workingHoursEnd:   '22:00',
      bookingIncrement:  30,
      clockFormat:       '12h',
      serviceTypes:      JSON.stringify(['Performance Coaching','Strength Training','HIIT','Mobility & Recovery','Sports Massage','Team Training']),
      stripeEnabled:     false,
    },
  });

  const dental = await prisma.tenant.upsert({
    where: { slug: 'dental-clinic' },
    update: {},
    create: {
      id:                'dental-clinic',
      name:              'Westside Dental',
      slug:              'dental-clinic',
      timezone:          'America/Chicago',
      workingHoursStart: '09:00',
      workingHoursEnd:   '17:00',
      bookingIncrement:  15,
      clockFormat:       '24h',
      serviceTypes:      JSON.stringify(['Check-up','Cleaning','Filling','Root Canal','Whitening','Consultation']),
      stripeEnabled:     true,
      stripePrice:       5000,
    },
  });

  // ── Users ─────────────────────────────────────────────────────────────────────

  const hash = await bcrypt.hash('admin123', 12);

  await prisma.user.upsert({
    where: { email: 'admin@apex-athletics.com' },
    update: {},
    create: {
      email:        'admin@apex-athletics.com',
      passwordHash: hash,
      name:         'Apex Admin',
      role:         'admin',
      tenantId:     gym.id,
    },
  });

  await prisma.user.upsert({
    where: { email: 'admin@dental-clinic.com' },
    update: {},
    create: {
      email:        'admin@dental-clinic.com',
      passwordHash: hash,
      name:         'Clinic Admin',
      role:         'admin',
      tenantId:     dental.id,
    },
  });

  // ── Sample Appointments ───────────────────────────────────────────────────────
  // Times in UTC; Apex Athletics is America/New_York (UTC-4 summer).
  // UTC 11–22 = 7 AM – 6 PM ET, safely within 05:30–22:00 working hours.

  const base = new Date();
  base.setUTCHours(0, 0, 0, 0);
  const dow = base.getUTCDay();
  const toMon = dow === 0 ? 1 : dow === 6 ? 2 : 0;

  function utcAt(dayOffset: number, hour: number, min: number): Date {
    const d = new Date(base);
    d.setUTCDate(base.getUTCDate() + toMon + dayOffset);
    d.setUTCHours(hour, min, 0, 0);
    return d;
  }

  const seedApts = [
    // Monday
    { id:'apt-s-001', tenantId:gym.id,    clientName:'Marcus Reid',   clientEmail:'marcus@example.com',  serviceType:'Performance Coaching', startTimeUtc:utcAt(0,11, 0), endTimeUtc:utcAt(0,12, 0), status:'confirmed' },
    { id:'apt-s-002', tenantId:gym.id,    clientName:'Sarah Okafor',  clientEmail:'sarah@example.com',   serviceType:'Strength Training',    startTimeUtc:utcAt(0,13,30), endTimeUtc:utcAt(0,14, 0), status:'confirmed' },
    { id:'apt-s-003', tenantId:gym.id,    clientName:'Jake Novak',    clientEmail:'jake@example.com',    serviceType:'HIIT',                 startTimeUtc:utcAt(0,16, 0), endTimeUtc:utcAt(0,16,30), status:'confirmed' },
    { id:'apt-s-004', tenantId:gym.id,    clientName:'Priya Sharma',  clientEmail:'priya@example.com',   serviceType:'Mobility & Recovery',  startTimeUtc:utcAt(0,21, 0), endTimeUtc:utcAt(0,21,30), status:'confirmed' },
    // Tuesday
    { id:'apt-s-005', tenantId:gym.id,    clientName:'Tom Chen',      clientEmail:'tom@example.com',     serviceType:'Strength Training',    startTimeUtc:utcAt(1,11,30), endTimeUtc:utcAt(1,12, 0), status:'confirmed' },
    { id:'apt-s-006', tenantId:gym.id,    clientName:'Leila Vasquez', clientEmail:'leila@example.com',   serviceType:'Performance Coaching', startTimeUtc:utcAt(1,14, 0), endTimeUtc:utcAt(1,15, 0), status:'confirmed' },
    { id:'apt-s-007', tenantId:gym.id,    clientName:'Dan Wright',    clientEmail:'dan@example.com',     serviceType:'Sports Massage',       startTimeUtc:utcAt(1,18, 0), endTimeUtc:utcAt(1,18,30), status:'confirmed' },
    // Wednesday
    { id:'apt-s-008', tenantId:gym.id,    clientName:'Aisha Nkemelu', clientEmail:'aisha@example.com',   serviceType:'HIIT',                 startTimeUtc:utcAt(2,11, 0), endTimeUtc:utcAt(2,11,30), status:'confirmed' },
    { id:'apt-s-009', tenantId:gym.id,    clientName:'Carlos Diaz',   clientEmail:'carlos@example.com',  serviceType:'Strength Training',    startTimeUtc:utcAt(2,16, 0), endTimeUtc:utcAt(2,16,30), status:'confirmed' },
    { id:'apt-s-010', tenantId:gym.id,    clientName:'Mia Torres',    clientEmail:'mia@example.com',     serviceType:'Sports Massage',       startTimeUtc:utcAt(2,20, 0), endTimeUtc:utcAt(2,20,30), status:'confirmed' },
    // Thursday
    { id:'apt-s-011', tenantId:gym.id,    clientName:'Emma Fischer',  clientEmail:'emma@example.com',    serviceType:'Performance Coaching', startTimeUtc:utcAt(3,11,30), endTimeUtc:utcAt(3,12,30), status:'confirmed' },
    { id:'apt-s-012', tenantId:gym.id,    clientName:'Jordan Blake',  clientEmail:'jordan@example.com',  serviceType:'Team Training',        startTimeUtc:utcAt(3,20, 0), endTimeUtc:utcAt(3,21, 0), status:'confirmed' },
    // Friday
    { id:'apt-s-013', tenantId:gym.id,    clientName:'Ryan Park',     clientEmail:'ryan@example.com',    serviceType:'Strength Training',    startTimeUtc:utcAt(4,12, 0), endTimeUtc:utcAt(4,12,30), status:'confirmed' },
    { id:'apt-s-014', tenantId:gym.id,    clientName:'Nina Osei',     clientEmail:'nina@example.com',    serviceType:'Mobility & Recovery',  startTimeUtc:utcAt(4,14, 0), endTimeUtc:utcAt(4,14,30), status:'confirmed' },
    { id:'apt-s-015', tenantId:gym.id,    clientName:'Leo Martínez',  clientEmail:'leo@example.com',     serviceType:'Performance Coaching', startTimeUtc:utcAt(4,17, 0), endTimeUtc:utcAt(4,18, 0), status:'confirmed' },
    // Westside Dental
    { id:'apt-s-016', tenantId:dental.id, clientName:'Carol White',   clientEmail:'carol@example.com',   serviceType:'Check-up',             startTimeUtc:utcAt(0,14, 0), endTimeUtc:utcAt(0,14,15), status:'confirmed' },
    { id:'apt-s-017', tenantId:dental.id, clientName:'Frank Torres',  clientEmail:'frank@example.com',   serviceType:'Cleaning',             startTimeUtc:utcAt(1,15, 0), endTimeUtc:utcAt(1,15,30), status:'confirmed' },
    { id:'apt-s-018', tenantId:dental.id, clientName:'Grace Park',    clientEmail:'grace@example.com',   serviceType:'Whitening',            startTimeUtc:utcAt(2,17, 0), endTimeUtc:utcAt(2,18, 0), status:'confirmed' },
    { id:'apt-s-019', tenantId:dental.id, clientName:'Ben Watkins',   clientEmail:'ben@example.com',     serviceType:'Filling',              startTimeUtc:utcAt(3,14,30), endTimeUtc:utcAt(3,15, 0), status:'confirmed' },
  ];
  for (const apt of seedApts) {
    await prisma.appointment.upsert({ where: { id: apt.id }, update: {}, create: apt });
  }

  const seedBlks = [
    { id:'blk-s-001', tenantId:gym.id,    label:'Floor Prep',          startTimeUtc:utcAt(0, 9,30), endTimeUtc:utcAt(0,10, 0) },
    { id:'blk-s-002', tenantId:gym.id,    label:'Staff Briefing',      startTimeUtc:utcAt(0,17, 0), endTimeUtc:utcAt(0,17,30) },
    { id:'blk-s-003', tenantId:gym.id,    label:'Equipment Maint.',    startTimeUtc:utcAt(2,15, 0), endTimeUtc:utcAt(2,16, 0) },
    { id:'blk-s-004', tenantId:dental.id, label:'Lunch Break',         startTimeUtc:utcAt(0,17, 0), endTimeUtc:utcAt(0,18, 0) },
    { id:'blk-s-005', tenantId:dental.id, label:'Sterilization Cycle', startTimeUtc:utcAt(2,16, 0), endTimeUtc:utcAt(2,17, 0) },
  ];
  for (const blk of seedBlks) {
    await prisma.blockoutPeriod.upsert({ where: { id: blk.id }, update: {}, create: blk });
  }

  console.log('✅ Seed complete');
  console.log('   Apex Athletics admin: admin@apex-athletics.com / admin123');
  console.log('   Westside Dental admin: admin@dental-clinic.com / admin123');
}

main()
  .catch(console.error)
  .finally(() => prisma.$disconnect());
