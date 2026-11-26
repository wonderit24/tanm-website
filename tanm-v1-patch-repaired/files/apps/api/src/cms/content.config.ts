import {
  CONTENT_STATUSES, EVENT_PUBLIC_STATUSES, EVENT_STATUSES, MEDIA_TYPES, PERMISSIONS,
  RESOURCE_ACCESS, RESOURCE_TYPES,
} from '../common/constants.js';

export type FieldDef =
  | { type: 'string'; required?: boolean; max?: number }
  | { type: 'text'; required?: boolean; max?: number }
  | { type: 'url'; required?: boolean }
  | { type: 'int'; required?: boolean; nullable?: boolean; min?: number; max?: number }
  | { type: 'bool' }
  | { type: 'date'; required?: boolean }
  | { type: 'json' }
  | { type: 'enum'; values: readonly string[]; required?: boolean }
  | { type: 'ref'; model: string; required?: boolean };

export interface EntityConfig {
  /** URL segment: /content/:entity */
  key: string;
  /** Prisma delegate name */
  model: string;
  fields: Record<string, FieldDef>;
  /** Field whose value seeds the unique slug. Entities without it are addressed by id. */
  slugFrom?: string;
  /** 'content' = DRAFT/IN_REVIEW/APPROVED/PUBLISHED/ARCHIVED; 'event' = event lifecycle; 'none' = no workflow */
  workflow: 'content' | 'event' | 'none';
  managePermission: string;
  publishPermission?: string;
  publicWhere: Record<string, unknown>;
  publicOrder: Record<string, 'asc' | 'desc'>[];
  adminOrder: Record<string, 'asc' | 'desc'>[];
  searchFields: string[];
  /** equality filters allowed on list endpoints */
  filters: string[];
  include?: Record<string, unknown>;
  /** consent rules for publication */
  consent?: { minorsField?: string; always?: boolean };
  /** the Prisma "status-like" visibility field for non-workflow entities */
  visibilityField?: string;
}

const P = PERMISSIONS;
const pub = { status: 'PUBLISHED' };
const assetMini = { select: { id: true, mimeType: true, kind: true, originalName: true, sizeBytes: true } };

export const ENTITIES: Record<string, EntityConfig> = {
  ministries: {
    key: 'ministries', model: 'ministry', slugFrom: 'name', workflow: 'none', visibilityField: 'isActive',
    managePermission: P.CONTENT_MANAGE, publicWhere: { isActive: true },
    publicOrder: [{ sortOrder: 'asc' }, { name: 'asc' }], adminOrder: [{ sortOrder: 'asc' }, { name: 'asc' }],
    searchFields: ['name', 'summary'], filters: [],
    fields: {
      name: { type: 'string', required: true, max: 120 }, summary: { type: 'string', max: 300 },
      description: { type: 'text' }, imageUrl: { type: 'url' }, isActive: { type: 'bool' },
      sortOrder: { type: 'int', min: 0, max: 10000 },
    },
  },
  series: {
    key: 'series', model: 'series', slugFrom: 'title', workflow: 'content',
    managePermission: P.CONTENT_MANAGE, publishPermission: P.CONTENT_PUBLISH, publicWhere: pub,
    publicOrder: [{ createdAt: 'desc' }], adminOrder: [{ createdAt: 'desc' }],
    searchFields: ['title', 'description'], filters: [],
    fields: { title: { type: 'string', required: true, max: 150 }, description: { type: 'text' }, imageUrl: { type: 'url' } },
  },
  campaigns: {
    key: 'campaigns', model: 'campaign', slugFrom: 'title', workflow: 'content',
    managePermission: P.CAMPAIGNS_MANAGE, publishPermission: P.CAMPAIGNS_MANAGE, publicWhere: pub,
    publicOrder: [{ startsOn: 'desc' }], adminOrder: [{ createdAt: 'desc' }],
    searchFields: ['title', 'description'], filters: [],
    fields: {
      title: { type: 'string', required: true, max: 150 }, description: { type: 'text' }, imageUrl: { type: 'url' },
      startsOn: { type: 'date' }, endsOn: { type: 'date' },
    },
  },
  events: {
    key: 'events', model: 'event', slugFrom: 'title', workflow: 'event',
    managePermission: P.EVENTS_MANAGE, publicWhere: { status: { in: EVENT_PUBLIC_STATUSES } },
    publicOrder: [{ startsAt: 'asc' }], adminOrder: [{ startsAt: 'desc' }],
    searchFields: ['title', 'description', 'location'], filters: ['ministryId', 'campaignId'],
    include: { ministry: { select: { id: true, slug: true, name: true } }, campaign: { select: { id: true, slug: true, title: true } } },
    fields: {
      title: { type: 'string', required: true, max: 150 }, description: { type: 'text' }, imageUrl: { type: 'url' },
      startsAt: { type: 'date', required: true }, endsAt: { type: 'date' }, location: { type: 'string', max: 200 },
      organizer: { type: 'string', max: 150 }, ministryId: { type: 'ref', model: 'ministry' },
      campaignId: { type: 'ref', model: 'campaign' }, registrationEnabled: { type: 'bool' },
      capacity: { type: 'int', nullable: true, min: 1, max: 1_000_000 }, registrationDeadline: { type: 'date' },
    },
  },
  media: {
    key: 'media', model: 'mediaItem', slugFrom: 'title', workflow: 'content',
    managePermission: P.CONTENT_MANAGE, publishPermission: P.CONTENT_PUBLISH, publicWhere: pub,
    publicOrder: [{ publishedAt: 'desc' }], adminOrder: [{ createdAt: 'desc' }],
    searchFields: ['title', 'description', 'speaker', 'topic', 'scripture'],
    filters: ['type', 'ministryId', 'seriesId', 'campaignId', 'eventId', 'topic', 'speaker'],
    consent: { minorsField: 'involvesMinors' },
    include: {
      ministry: { select: { id: true, slug: true, name: true } }, series: { select: { id: true, slug: true, title: true } },
      campaign: { select: { id: true, slug: true, title: true } }, event: { select: { id: true, slug: true, title: true } },
      fileAsset: assetMini, thumbnailAsset: assetMini,
    },
    fields: {
      type: { type: 'enum', values: MEDIA_TYPES, required: true }, title: { type: 'string', required: true, max: 200 },
      description: { type: 'text', max: 5000 }, speaker: { type: 'string', max: 150 }, topic: { type: 'string', max: 150 },
      scripture: { type: 'string', max: 150 }, externalUrl: { type: 'url' },
      fileAssetId: { type: 'ref', model: 'mediaAsset' }, thumbnailAssetId: { type: 'ref', model: 'mediaAsset' },
      eventId: { type: 'ref', model: 'event' }, ministryId: { type: 'ref', model: 'ministry' },
      seriesId: { type: 'ref', model: 'series' }, campaignId: { type: 'ref', model: 'campaign' },
      involvesMinors: { type: 'bool' }, consentConfirmed: { type: 'bool' },
    },
  },
  resources: {
    key: 'resources', model: 'resource', slugFrom: 'title', workflow: 'content',
    managePermission: P.CONTENT_MANAGE, publishPermission: P.CONTENT_PUBLISH, publicWhere: pub,
    publicOrder: [{ publishedAt: 'desc' }], adminOrder: [{ createdAt: 'desc' }],
    searchFields: ['title', 'summary'], filters: ['type', 'access', 'ministryId', 'seriesId', 'campaignId', 'eventId'],
    include: {
      ministry: { select: { id: true, slug: true, name: true } }, series: { select: { id: true, slug: true, title: true } },
      campaign: { select: { id: true, slug: true, title: true } }, event: { select: { id: true, slug: true, title: true } },
      fileAsset: assetMini,
    },
    fields: {
      title: { type: 'string', required: true, max: 200 }, type: { type: 'enum', values: RESOURCE_TYPES, required: true },
      summary: { type: 'string', max: 500 }, body: { type: 'text' }, access: { type: 'enum', values: RESOURCE_ACCESS },
      fileAssetId: { type: 'ref', model: 'mediaAsset' }, ministryId: { type: 'ref', model: 'ministry' },
      seriesId: { type: 'ref', model: 'series' }, campaignId: { type: 'ref', model: 'campaign' },
      eventId: { type: 'ref', model: 'event' },
    },
  },
  testimonies: {
    key: 'testimonies', model: 'testimony', slugFrom: 'title', workflow: 'content',
    managePermission: P.CONTENT_MANAGE, publishPermission: P.CONTENT_PUBLISH, publicWhere: pub,
    publicOrder: [{ publishedAt: 'desc' }], adminOrder: [{ createdAt: 'desc' }],
    searchFields: ['title', 'body', 'authorName'], filters: ['eventId', 'campaignId'],
    consent: { minorsField: 'involvesMinors', always: true },
    fields: {
      title: { type: 'string', required: true, max: 200 }, authorName: { type: 'string', required: true, max: 120 },
      body: { type: 'text', required: true }, involvesMinors: { type: 'bool' }, consentConfirmed: { type: 'bool' },
      eventId: { type: 'ref', model: 'event' }, campaignId: { type: 'ref', model: 'campaign' },
    },
  },
  pages: {
    key: 'pages', model: 'page', slugFrom: 'title', workflow: 'content',
    managePermission: P.CONTENT_MANAGE, publishPermission: P.CONTENT_PUBLISH, publicWhere: pub,
    publicOrder: [{ title: 'asc' }], adminOrder: [{ title: 'asc' }], searchFields: ['title', 'body'], filters: [],
    fields: {
      title: { type: 'string', required: true, max: 200 }, body: { type: 'text', required: true },
      seoTitle: { type: 'string', max: 70 }, seoDescription: { type: 'string', max: 200 },
    },
  },
  announcements: {
    key: 'announcements', model: 'announcement', workflow: 'content',
    managePermission: P.COMMUNICATIONS_MANAGE, publishPermission: P.COMMUNICATIONS_MANAGE, publicWhere: pub,
    publicOrder: [{ isImportant: 'desc' }, { publishedAt: 'desc' }], adminOrder: [{ createdAt: 'desc' }],
    searchFields: ['title', 'body'], filters: [],
    fields: {
      title: { type: 'string', required: true, max: 200 }, body: { type: 'text', required: true, max: 5000 },
      isImportant: { type: 'bool' }, startsOn: { type: 'date' }, endsOn: { type: 'date' },
    },
  },
  faqs: {
    key: 'faqs', model: 'faq', workflow: 'none', visibilityField: 'isVisible',
    managePermission: P.CONTENT_MANAGE, publicWhere: { isVisible: true },
    publicOrder: [{ sortOrder: 'asc' }], adminOrder: [{ sortOrder: 'asc' }], searchFields: ['question', 'answer'], filters: ['category'],
    fields: {
      question: { type: 'string', required: true, max: 300 }, answer: { type: 'text', required: true, max: 5000 },
      category: { type: 'string', max: 80 }, sortOrder: { type: 'int', min: 0, max: 10000 }, isVisible: { type: 'bool' },
    },
  },
  leadership: {
    key: 'leadership', model: 'leadershipMember', workflow: 'none', visibilityField: 'isVisible',
    managePermission: P.CONTENT_MANAGE, publicWhere: { isVisible: true },
    publicOrder: [{ sortOrder: 'asc' }], adminOrder: [{ sortOrder: 'asc' }], searchFields: ['name', 'role'], filters: [],
    fields: {
      name: { type: 'string', required: true, max: 120 }, role: { type: 'string', required: true, max: 120 },
      bio: { type: 'text', max: 3000 }, imageUrl: { type: 'url' }, sortOrder: { type: 'int', min: 0, max: 10000 },
      isVisible: { type: 'bool' },
    },
  },
  sections: {
    key: 'sections', model: 'contentSection', workflow: 'none', visibilityField: 'isVisible',
    managePermission: P.CONTENT_MANAGE, publicWhere: { isVisible: true },
    publicOrder: [{ sortOrder: 'asc' }], adminOrder: [{ pageKey: 'asc' }, { sortOrder: 'asc' }], searchFields: ['title', 'key'], filters: ['pageKey'],
    fields: {
      pageKey: { type: 'string', required: true, max: 60 }, key: { type: 'string', required: true, max: 60 },
      title: { type: 'string', max: 200 }, body: { type: 'text' }, data: { type: 'json' },
      sortOrder: { type: 'int', min: 0, max: 10000 }, isVisible: { type: 'bool' },
    },
  },
};

export const STATUS_VALUES = { content: CONTENT_STATUSES, event: EVENT_STATUSES } as const;

/** Event lifecycle transitions. */
export const EVENT_TRANSITIONS: Record<string, string[]> = {
  DRAFT: ['PUBLISHED', 'ARCHIVED'],
  PUBLISHED: ['REGISTRATION_OPEN', 'COMPLETED', 'DRAFT', 'ARCHIVED'],
  REGISTRATION_OPEN: ['REGISTRATION_CLOSED', 'COMPLETED', 'PUBLISHED'],
  REGISTRATION_CLOSED: ['REGISTRATION_OPEN', 'COMPLETED'],
  COMPLETED: ['ARCHIVED'],
  ARCHIVED: ['DRAFT'],
};
