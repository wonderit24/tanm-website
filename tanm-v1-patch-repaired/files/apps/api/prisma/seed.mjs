import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@prisma/client';
import * as argon2 from 'argon2';

const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
  throw new Error('DATABASE_URL is not configured');
}

const adapter = new PrismaPg({ connectionString });
const prisma = new PrismaClient({ adapter });

// NOTE: keep in sync with apps/api/src/common/constants.ts (a unit test enforces this).
const PERMISSIONS = {
  'partnership.approve_application': 'Approve partnership applications.',
  'partnership.view_applications': 'View partnership applications and applicant details.',
  'partnership.manage_partners': 'Suspend or reactivate partners.',
  'finance.view_transactions': 'View payment transactions.',
  'finance.view_giving': 'View giving records.',
  'finance.verify_giving': 'Verify, reject or request correction of manual giving records.',
  'finance.correct_giving': 'Correct giving records (with reason, audited).',
  'finance.view_reports': 'View and export giving reports.',
  'events.manage': 'Create and manage events and attendance.',
  'events.view_registrations': 'View and export event registrations.',
  'content.manage': 'Create and edit ministries, media, resources, pages and other content.',
  'content.publish': 'Approve and publish content.',
  'campaigns.manage': 'Manage campaigns.',
  'communications.manage': 'Manage announcements, notifications and contact messages.',
  'users.view': 'View users and roles.',
  'users.manage': 'Assign roles and activate or deactivate users.',
  'audit.view': 'View the audit log.',
  'reports.view': 'View operational reports.',
  'settings.manage': 'Manage site settings.',
};

const ALL = Object.keys(PERMISSIONS);

const ROLES = {
  'Super Admin': {
    description: 'Administrative role for authorized platform management.',
    permissions: ALL,
  },
  'Partnership Officer': {
    description: 'Reviews and manages partnership applications.',
    permissions: ['partnership.approve_application', 'partnership.view_applications', 'partnership.manage_partners', 'reports.view'],
  },
  'Finance Officer': {
    description: 'Verifies giving records and manages financial reporting.',
    permissions: ['finance.view_transactions', 'finance.view_giving', 'finance.verify_giving', 'finance.correct_giving', 'finance.view_reports', 'reports.view'],
  },
  'Event Manager': {
    description: 'Manages events, registrations and attendance.',
    permissions: ['events.manage', 'events.view_registrations', 'reports.view'],
  },
  'Content Manager': {
    description: 'Manages and publishes site content, media and resources.',
    permissions: ['content.manage', 'content.publish', 'campaigns.manage'],
  },
  'Communications Manager': {
    description: 'Manages announcements, campaigns, notifications and contact messages.',
    permissions: ['communications.manage', 'campaigns.manage', 'content.manage'],
  },
};

async function main() {
  const permissionIds = new Map();
  for (const [key, description] of Object.entries(PERMISSIONS)) {
    const permission = await prisma.permission.upsert({
      where: { key },
      update: { description },
      create: { key, description },
    });
    permissionIds.set(key, permission.id);
  }

  for (const [name, def] of Object.entries(ROLES)) {
    const role = await prisma.role.upsert({
      where: { name },
      update: { description: def.description },
      create: { name, description: def.description },
    });
    for (const key of def.permissions) {
      const permissionId = permissionIds.get(key);
      await prisma.rolePermission.upsert({
        where: { roleId_permissionId: { roleId: role.id, permissionId } },
        update: {},
        create: { roleId: role.id, permissionId },
      });
    }
  }

  // Optional: bootstrap the first Super Admin from environment variables (never from source files).
  const adminEmail = process.env.SEED_ADMIN_EMAIL?.trim().toLowerCase();
  const adminPassword = process.env.SEED_ADMIN_PASSWORD;
  if (adminEmail && adminPassword) {
    if (adminPassword.length < 12) {
      throw new Error('SEED_ADMIN_PASSWORD must be at least 12 characters');
    }
    let admin = await prisma.user.findUnique({ where: { email: adminEmail } });
    if (!admin) {
      admin = await prisma.user.create({
        data: { email: adminEmail, passwordHash: await argon2.hash(adminPassword), firstName: 'TANM', lastName: 'Administrator' },
      });
      console.log(`Created Super Admin account for ${adminEmail}.`);
    } else {
      console.log(`Account ${adminEmail} already exists; its password was not changed.`);
    }
    const superAdmin = await prisma.role.findUniqueOrThrow({ where: { name: 'Super Admin' } });
    await prisma.userRole.upsert({
      where: { userId_roleId: { userId: admin.id, roleId: superAdmin.id } },
      update: {},
      create: { userId: admin.id, roleId: superAdmin.id },
    });
  } else {
    console.log('SEED_ADMIN_EMAIL / SEED_ADMIN_PASSWORD not set: no admin account created.');
  }

  // Default navigation (created once; edits made in the admin portal are never overwritten).
  await prisma.siteSetting.upsert({
    where: { key: 'navigation' },
    update: {},
    create: {
      key: 'navigation',
      value: [
        { label: 'About', href: '/about' },
        { label: 'Ministries', href: '/ministries' },
        { label: 'Events', href: '/events' },
        { label: 'Media', href: '/media' },
        { label: 'Resources', href: '/resources' },
        { label: 'Partnership', href: '/partnership' },
        { label: 'Give', href: '/give' },
      ],
    },
  });

  console.log('RBAC seed completed successfully.');
  console.log(`Created or confirmed ${Object.keys(ROLES).length} roles and ${ALL.length} permissions.`);
}

main()
  .catch((error) => {
    console.error('RBAC seed failed.');
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
