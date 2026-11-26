/** Single source of truth for permission keys, roles and workflow states. */

export const PERMISSIONS = {
  // existing
  PARTNERSHIP_APPROVE: 'partnership.approve_application',
  // new
  PARTNERSHIP_VIEW: 'partnership.view_applications',
  PARTNERS_MANAGE: 'partnership.manage_partners',
  FINANCE_VIEW_TRANSACTIONS: 'finance.view_transactions',
  FINANCE_VIEW_GIVING: 'finance.view_giving',
  FINANCE_VERIFY_GIVING: 'finance.verify_giving',
  FINANCE_CORRECT_GIVING: 'finance.correct_giving',
  FINANCE_VIEW_REPORTS: 'finance.view_reports',
  EVENTS_MANAGE: 'events.manage',
  EVENTS_VIEW_REGISTRATIONS: 'events.view_registrations',
  CONTENT_MANAGE: 'content.manage',
  CONTENT_PUBLISH: 'content.publish',
  CAMPAIGNS_MANAGE: 'campaigns.manage',
  COMMUNICATIONS_MANAGE: 'communications.manage',
  USERS_VIEW: 'users.view',
  USERS_MANAGE: 'users.manage',
  AUDIT_VIEW: 'audit.view',
  REPORTS_VIEW: 'reports.view',
  SETTINGS_MANAGE: 'settings.manage',
} as const;

export type PermissionKey = (typeof PERMISSIONS)[keyof typeof PERMISSIONS];
export const ALL_PERMISSIONS: string[] = Object.values(PERMISSIONS);

const P = PERMISSIONS;

/** Role -> permissions. Mirrored in apps/api/prisma/seed.mjs (a spec checks they stay in sync). */
export const ROLE_PERMISSIONS: Record<string, string[]> = {
  'Super Admin': ALL_PERMISSIONS,
  'Partnership Officer': [P.PARTNERSHIP_APPROVE, P.PARTNERSHIP_VIEW, P.PARTNERS_MANAGE, P.REPORTS_VIEW],
  'Finance Officer': [
    P.FINANCE_VIEW_TRANSACTIONS, P.FINANCE_VIEW_GIVING, P.FINANCE_VERIFY_GIVING,
    P.FINANCE_CORRECT_GIVING, P.FINANCE_VIEW_REPORTS, P.REPORTS_VIEW,
  ],
  'Event Manager': [P.EVENTS_MANAGE, P.EVENTS_VIEW_REGISTRATIONS, P.REPORTS_VIEW],
  'Content Manager': [P.CONTENT_MANAGE, P.CONTENT_PUBLISH, P.CAMPAIGNS_MANAGE],
  'Communications Manager': [P.COMMUNICATIONS_MANAGE, P.CAMPAIGNS_MANAGE, P.CONTENT_MANAGE],
};

export const CONTENT_STATUSES = ['DRAFT', 'IN_REVIEW', 'APPROVED', 'PUBLISHED', 'ARCHIVED'] as const;
export type ContentStatus = (typeof CONTENT_STATUSES)[number];

export const EVENT_STATUSES = [
  'DRAFT', 'PUBLISHED', 'REGISTRATION_OPEN', 'REGISTRATION_CLOSED', 'COMPLETED', 'ARCHIVED',
] as const;
export const EVENT_PUBLIC_STATUSES = ['PUBLISHED', 'REGISTRATION_OPEN', 'REGISTRATION_CLOSED', 'COMPLETED'];

export const GIVING_PURPOSES = ['GENERAL', 'PARTNERSHIP', 'MINISTRY', 'EVENT', 'CAMPAIGN', 'PROJECT', 'OTHER'] as const;
export const GIVING_METHODS = ['CARD', 'BANK_TRANSFER', 'CASH', 'OTHER', 'ONLINE'] as const;
export const MANUAL_GIVING_METHODS = ['BANK_TRANSFER', 'CASH', 'OTHER'] as const;
export const COMMITMENT_FREQUENCIES = ['MONTHLY', 'QUARTERLY', 'ANNUALLY', 'ONE_TIME', 'FLEXIBLE'] as const;
export const MEDIA_TYPES = ['MESSAGE', 'VIDEO', 'AUDIO', 'PHOTO', 'TESTIMONY', 'REEL', 'EXCERPT'] as const;
export const RESOURCE_TYPES = ['DEVOTIONAL', 'STUDY_GUIDE', 'DOCUMENT', 'LINK', 'OTHER'] as const;
export const RESOURCE_ACCESS = ['PUBLIC', 'REGISTERED', 'PARTNERS', 'STAFF'] as const;

export const CURRENCY = 'NGN';
export const MIN_GIFT = 100; // NGN
export const MAX_GIFT = 100_000_000; // NGN, sanity ceiling
