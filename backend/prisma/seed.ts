import { PrismaClient, UserRole, CameraStatus, RtspTransport } from '@prisma/client';
import dotenv from 'dotenv';

dotenv.config({ path: '../.env' });
dotenv.config();

const prisma = new PrismaClient();

const SEED_PROPERTIES = [
  {
    code: 'PROP-01',
    name: 'Property 01 - Headquarters (Placeholder)',
    location: 'Building A - Main Campus',
    description: 'Primary corporate office and reception monitoring',
    nvr: {
      name: 'NVR-01 (HQ)',
      model: 'Hikvision DS-7604NI-K1/4P',
      host: process.env.NVR_01_HOST || '10.10.1.10',
      usernameEnvKey: 'NVR_01_USER',
      passwordEnvKey: 'NVR_01_PASS',
    },
    cameras: [
      {
        name: 'Front Entrance Gate',
        channelNumber: 1,
        streamIdentifier: 'prop1-cam1',
      },
      {
        name: 'Loading Dock & Rear Yard',
        channelNumber: 2,
        streamIdentifier: 'prop1-cam2',
      },
    ],
  },
  {
    code: 'PROP-02',
    name: 'Property 02 - North Warehouse (Placeholder)',
    location: 'North Industrial Park',
    description: 'Logistics and inventory storage facility',
    nvr: {
      name: 'NVR-02 (North Warehouse)',
      model: 'Hikvision DS-7608NI-I2/8P',
      host: process.env.NVR_02_HOST || '10.10.2.10',
      usernameEnvKey: 'NVR_02_USER',
      passwordEnvKey: 'NVR_02_PASS',
    },
    cameras: [
      {
        name: 'Bay 1-2 Shipping Doors',
        channelNumber: 1,
        streamIdentifier: 'prop2-cam1',
      },
      {
        name: 'Perimeter North Fence',
        channelNumber: 2,
        streamIdentifier: 'prop2-cam2',
      },
    ],
  },
  {
    code: 'PROP-03',
    name: 'Property 03 - East Distribution Hub (Placeholder)',
    location: 'East Commerce Blvd',
    description: 'Regional dispatch and fleet parking',
    nvr: {
      name: 'NVR-03 (East Hub)',
      model: 'Hikvision DS-7604NI-K1/4P',
      host: process.env.NVR_03_HOST || '10.10.3.10',
      usernameEnvKey: 'NVR_03_USER',
      passwordEnvKey: 'NVR_03_PASS',
    },
    cameras: [
      {
        name: 'Fleet Parking Lot',
        channelNumber: 1,
        streamIdentifier: 'prop3-cam1',
      },
      {
        name: 'Dispatch Office Entry',
        channelNumber: 2,
        streamIdentifier: 'prop3-cam2',
      },
    ],
  },
  {
    code: 'PROP-04',
    name: 'Property 04 - South Retail Annex (Placeholder)',
    location: 'South District',
    description: 'Customer service center and showroom',
    nvr: {
      name: 'NVR-04 (South Annex)',
      model: 'Hikvision DS-7604NI-K1/4P',
      host: process.env.NVR_04_HOST || '10.10.4.10',
      usernameEnvKey: 'NVR_04_USER',
      passwordEnvKey: 'NVR_04_PASS',
    },
    cameras: [
      {
        name: 'Main Showroom Floor',
        channelNumber: 1,
        streamIdentifier: 'prop4-cam1',
      },
      {
        name: 'Service Counter & Rear Exit',
        channelNumber: 2,
        streamIdentifier: 'prop4-cam2',
      },
    ],
  },
  {
    code: 'PROP-05',
    name: 'Property 05 - West Operations Annex (Placeholder)',
    location: 'West Tech Park',
    description: 'Equipment maintenance and backup depot',
    nvr: {
      name: 'NVR-05 (West Annex)',
      model: 'Hikvision DS-7604NI-K1/4P',
      host: process.env.NVR_05_HOST || '10.10.5.10',
      usernameEnvKey: 'NVR_05_USER',
      passwordEnvKey: 'NVR_05_PASS',
    },
    cameras: [
      {
        name: 'Main Gate & Access Control',
        channelNumber: 1,
        streamIdentifier: 'prop5-cam1',
      },
      {
        name: 'Maintenance Bay Interior',
        channelNumber: 2,
        streamIdentifier: 'prop5-cam2',
      },
    ],
  },
];

async function main() {
  console.log('Seeding Company CCTV database...');

  const adminEmail = (process.env.SEED_ADMIN_EMAIL || 'admin@yourcompany.com').toLowerCase();
  const adminName = process.env.SEED_ADMIN_NAME || 'System Administrator';

  await prisma.user.upsert({
    where: { email: adminEmail },
    update: {
      displayName: adminName,
      role: UserRole.ADMIN,
      isActive: true,
    },
    create: {
      email: adminEmail,
      displayName: adminName,
      role: UserRole.ADMIN,
      isActive: true,
    },
  });

  for (const propData of SEED_PROPERTIES) {
    const property = await prisma.property.upsert({
      where: { code: propData.code },
      update: {},
      create: {
        code: propData.code,
        name: propData.name,
        location: propData.location,
        description: propData.description,
        isActive: true,
      },
    });

    const nvr = await prisma.nVR.upsert({
      where: { propertyId: property.id },
      update: {},
      create: {
        propertyId: property.id,
        name: propData.nvr.name,
        model: propData.nvr.model,
        host: propData.nvr.host,
        rtspPort: 554,
        httpPort: 80,
        usernameEnvKey: propData.nvr.usernameEnvKey,
        passwordEnvKey: propData.nvr.passwordEnvKey,
        rtspTransport: RtspTransport.tcp,
        isOnline: true,
        notes: 'Hikvision NVR connected via private site-to-site VPN',
      },
    });

    for (const camData of propData.cameras) {
      await prisma.camera.upsert({
        where: { streamIdentifier: camData.streamIdentifier },
        update: {},
        create: {
          propertyId: property.id,
          nvrId: nvr.id,
          name: camData.name,
          channelNumber: camData.channelNumber,
          streamType: 'sub',
          streamIdentifier: camData.streamIdentifier,
          rtspPathTemplate: '/Streaming/Channels/{channel}02',
          status: CameraStatus.UNKNOWN,
          isEnabled: true,
        },
      });
    }
  }

  console.log('Seed completed: 1 admin user, 5 properties, 5 NVRs, 10 cameras.');
}

main()
  .catch((err) => {
    console.error('Seed failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
