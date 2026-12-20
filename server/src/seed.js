require('dotenv').config();

const bcrypt = require('bcryptjs');
const { connectDb } = require('./db');
const User = require('./models/User');
const Job = require('./models/Job');
const Application = require('./models/Application');

const PASSWORD = 'password123';

function hoursFromNow(hours) {
  return new Date(Date.now() + hours * 60 * 60 * 1000);
}

function point(lng, lat) {
  return { type: 'Point', coordinates: [lng, lat] };
}

async function seed() {
  await connectDb(process.env.MONGO_URI);
  await Promise.all([User.deleteMany({}), Job.deleteMany({}), Application.deleteMany({})]);
  const passwordHash = await bcrypt.hash(PASSWORD, 10);

  const [asha, bilal] = await User.create([
    {
      name: 'Asha Rao',
      phone: '9000000001',
      passwordHash,
      role: 'owner',
      shopName: 'Asha Provisions',
      shopType: 'retail',
      shopAddress: '12 Market Road, Bengaluru',
    },
    {
      name: 'Bilal Khan',
      phone: '9000000002',
      passwordHash,
      role: 'owner',
      shopName: 'Bilal Bakes',
      shopType: 'bakery',
      shopAddress: '88 Church Street, Bengaluru',
    },
  ]);

  await User.create([
    { name: 'Meera Nair', phone: '9000000011', passwordHash, role: 'worker' },
    { name: 'Ravi Das', phone: '9000000012', passwordHash, role: 'worker' },
    { name: 'Neha Shah', phone: '9000000013', passwordHash, role: 'worker' },
  ]);

  await Job.create([
    {
      ownerId: asha._id,
      title: 'Counter helper',
      description: 'Take orders and pack bags during the evening rush.',
      payAmount: 400,
      startTime: hoursFromNow(24),
      durationHours: 4,
      address: '12 Market Road, Bengaluru',
      location: point(77.5946, 12.975),
    },
    {
      ownerId: asha._id,
      title: 'Shelf stacking',
      description: 'Restock shelves and keep the aisle clear.',
      payAmount: 350,
      startTime: hoursFromNow(28),
      durationHours: 3,
      address: '14 Market Road, Bengaluru',
      location: point(77.598, 12.978),
    },
    {
      ownerId: bilal._id,
      title: 'Oven assistant',
      description: 'Help tray bread and clean the bench.',
      payAmount: 500,
      startTime: hoursFromNow(30),
      durationHours: 5,
      address: '88 Church Street, Bengaluru',
      location: point(77.596, 12.968),
    },
    {
      ownerId: bilal._id,
      title: 'Festival stall helper',
      description: 'Pack boxes at a stall well outside the usual 5 km feed.',
      payAmount: 450,
      startTime: hoursFromNow(36),
      durationHours: 4,
      address: 'Outer Ring, north Bengaluru',
      location: point(77.5946, 13.05),
    },
    {
      ownerId: asha._id,
      title: 'Billing desk',
      description: 'Run the billing counter for the morning shift.',
      payAmount: 420,
      startTime: hoursFromNow(48),
      durationHours: 6,
      address: '20 Residency Road, Bengaluru',
      location: point(77.601, 12.972),
    },
  ]);

  console.log('Seeded EXTRA HANDS.');
  console.log('Retail owner  9000000001  Asha Provisions');
  console.log('Bakery owner  9000000002  Bilal Bakes');
  console.log('Workers       9000000011, 9000000012, 9000000013');
  console.log(`Password      ${PASSWORD}`);
  console.log('Demo map point for a nearby worker: lat 12.9716, lng 77.5946');
  console.log('Four jobs are within 5 km of that point. Festival stall helper is about 9 km north.');
  await require('mongoose').disconnect();
}

seed().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
