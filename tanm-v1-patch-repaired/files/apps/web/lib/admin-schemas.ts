// UI descriptions of each schema-driven content type. The API (content.config.ts) validates everything again;
// this file only controls which inputs the admin forms show.
export type FieldType = "text" | "textarea" | "number" | "checkbox" | "datetime" | "url" | "select" | "ref" | "asset" | "json";

export interface FieldSpec {
  name: string;
  label: string;
  type: FieldType;
  required?: boolean;
  options?: [string, string][];
  refEntity?: string;
  assetVisibility?: "PUBLIC" | "PRIVATE";
  hint?: string;
}

export interface EntitySpec {
  key: string;
  title: string;
  singular: string;
  workflow: "content" | "event" | "none";
  columns: { key: string; label: string }[];
  fields: FieldSpec[];
  intro?: string;
}

const opt = (...v: string[]): [string, string][] => v.map((x) => [x, x.replace(/_/g, " ").toLowerCase().replace(/^\w/, (c) => c.toUpperCase())]);

export const ENTITY_SPECS: Record<string, EntitySpec> = {
  ministries: {
    key: "ministries", title: "Ministries", singular: "ministry", workflow: "none",
    columns: [{ key: "name", label: "Name" }, { key: "isActive", label: "Active" }, { key: "sortOrder", label: "Order" }],
    fields: [
      { name: "name", label: "Name", type: "text", required: true }, { name: "summary", label: "Short summary", type: "text" },
      { name: "description", label: "Description", type: "textarea" }, { name: "imageUrl", label: "Image URL", type: "url" },
      { name: "sortOrder", label: "Display order", type: "number" }, { name: "isActive", label: "Show on the public site", type: "checkbox" },
    ],
  },
  series: {
    key: "series", title: "Series", singular: "series", workflow: "content",
    columns: [{ key: "title", label: "Title" }, { key: "status", label: "Status" }],
    fields: [
      { name: "title", label: "Title", type: "text", required: true }, { name: "description", label: "Description", type: "textarea" },
      { name: "imageUrl", label: "Image URL", type: "url" },
    ],
  },
  campaigns: {
    key: "campaigns", title: "Campaigns", singular: "campaign", workflow: "content",
    columns: [{ key: "title", label: "Title" }, { key: "startsOn", label: "Starts" }, { key: "status", label: "Status" }],
    fields: [
      { name: "title", label: "Title", type: "text", required: true }, { name: "description", label: "Description", type: "textarea" },
      { name: "imageUrl", label: "Image URL", type: "url" }, { name: "startsOn", label: "Starts", type: "datetime" }, { name: "endsOn", label: "Ends", type: "datetime" },
    ],
  },
  events: {
    key: "events", title: "Events", singular: "event", workflow: "event",
    columns: [{ key: "title", label: "Title" }, { key: "startsAt", label: "Starts" }, { key: "status", label: "Status" }],
    fields: [
      { name: "title", label: "Title", type: "text", required: true }, { name: "description", label: "Description", type: "textarea" },
      { name: "startsAt", label: "Starts", type: "datetime", required: true }, { name: "endsAt", label: "Ends", type: "datetime" },
      { name: "location", label: "Location", type: "text" }, { name: "organizer", label: "Organizer", type: "text" },
      { name: "imageUrl", label: "Image URL", type: "url" }, { name: "ministryId", label: "Ministry", type: "ref", refEntity: "ministries" },
      { name: "campaignId", label: "Campaign", type: "ref", refEntity: "campaigns" },
      { name: "registrationEnabled", label: "Require registration", type: "checkbox" }, { name: "capacity", label: "Capacity (blank = unlimited)", type: "number" },
      { name: "registrationDeadline", label: "Registration deadline", type: "datetime" },
    ],
  },
  media: {
    key: "media", title: "Media", singular: "media item", workflow: "content",
    intro: "Large videos should be hosted externally (for example YouTube) and linked below. Uploads are limited to 25 MB.",
    columns: [{ key: "title", label: "Title" }, { key: "type", label: "Type" }, { key: "status", label: "Status" }],
    fields: [
      { name: "type", label: "Type", type: "select", required: true, options: opt("MESSAGE", "VIDEO", "AUDIO", "PHOTO", "TESTIMONY", "REEL", "EXCERPT") },
      { name: "title", label: "Title", type: "text", required: true }, { name: "description", label: "Description", type: "textarea" },
      { name: "speaker", label: "Speaker", type: "text" }, { name: "topic", label: "Topic", type: "text" }, { name: "scripture", label: "Scripture", type: "text" },
      { name: "externalUrl", label: "External link (e.g. YouTube)", type: "url" },
      { name: "fileAssetId", label: "Uploaded file", type: "asset", assetVisibility: "PUBLIC" },
      { name: "thumbnailAssetId", label: "Thumbnail image", type: "asset", assetVisibility: "PUBLIC" },
      { name: "ministryId", label: "Ministry", type: "ref", refEntity: "ministries" }, { name: "seriesId", label: "Series", type: "ref", refEntity: "series" },
      { name: "campaignId", label: "Campaign", type: "ref", refEntity: "campaigns" }, { name: "eventId", label: "Event", type: "ref", refEntity: "events" },
      { name: "involvesMinors", label: "Features people under 18", type: "checkbox" },
      { name: "consentConfirmed", label: "Consent confirmed (parent/guardian where required)", type: "checkbox", hint: "Required before content involving minors can be approved or published." },
    ],
  },
  resources: {
    key: "resources", title: "Resources", singular: "resource", workflow: "content",
    columns: [{ key: "title", label: "Title" }, { key: "access", label: "Access" }, { key: "status", label: "Status" }],
    fields: [
      { name: "title", label: "Title", type: "text", required: true },
      { name: "type", label: "Type", type: "select", required: true, options: opt("DEVOTIONAL", "STUDY_GUIDE", "DOCUMENT", "LINK", "OTHER") },
      { name: "access", label: "Who can access", type: "select", options: opt("PUBLIC", "REGISTERED", "PARTNERS", "STAFF"), hint: "Anything other than Public needs a PRIVATE file (upload it below as private). Restricted resources never appear in public lists or search." },
      { name: "summary", label: "Summary", type: "text" }, { name: "body", label: "Content", type: "textarea" },
      { name: "fileAssetId", label: "File", type: "asset", assetVisibility: "PRIVATE", hint: "Uploaded as private: only reachable through this resource's access rule." },
      { name: "ministryId", label: "Ministry", type: "ref", refEntity: "ministries" }, { name: "seriesId", label: "Series", type: "ref", refEntity: "series" },
      { name: "campaignId", label: "Campaign", type: "ref", refEntity: "campaigns" }, { name: "eventId", label: "Event", type: "ref", refEntity: "events" },
    ],
  },
  testimonies: {
    key: "testimonies", title: "Testimonies", singular: "testimony", workflow: "content",
    intro: "Every testimony needs confirmed consent from the author (and a parent or guardian for under-18s) before it can be approved or published.",
    columns: [{ key: "title", label: "Title" }, { key: "authorName", label: "Author" }, { key: "status", label: "Status" }],
    fields: [
      { name: "title", label: "Title", type: "text", required: true }, { name: "authorName", label: "Author (as they wish to be named)", type: "text", required: true },
      { name: "body", label: "Testimony", type: "textarea", required: true },
      { name: "involvesMinors", label: "Author is under 18", type: "checkbox" }, { name: "consentConfirmed", label: "Consent confirmed", type: "checkbox" },
      { name: "eventId", label: "Event", type: "ref", refEntity: "events" }, { name: "campaignId", label: "Campaign", type: "ref", refEntity: "campaigns" },
    ],
  },
  pages: {
    key: "pages", title: "Pages", singular: "page", workflow: "content",
    intro: "Published pages are available at /p/<slug>. The page with slug 'about' powers the About page.",
    columns: [{ key: "title", label: "Title" }, { key: "slug", label: "Slug" }, { key: "status", label: "Status" }],
    fields: [
      { name: "title", label: "Title", type: "text", required: true }, { name: "body", label: "Content", type: "textarea", required: true },
      { name: "seoTitle", label: "SEO title", type: "text" }, { name: "seoDescription", label: "SEO description", type: "text" },
    ],
  },
  announcements: {
    key: "announcements", title: "Announcements", singular: "announcement", workflow: "content",
    columns: [{ key: "title", label: "Title" }, { key: "isImportant", label: "Important" }, { key: "status", label: "Status" }],
    fields: [
      { name: "title", label: "Title", type: "text", required: true }, { name: "body", label: "Message", type: "textarea", required: true },
      { name: "isImportant", label: "Important", type: "checkbox" }, { name: "startsOn", label: "Show from", type: "datetime" }, { name: "endsOn", label: "Show until", type: "datetime" },
    ],
  },
  faqs: {
    key: "faqs", title: "FAQs", singular: "FAQ", workflow: "none",
    columns: [{ key: "question", label: "Question" }, { key: "category", label: "Category" }, { key: "isVisible", label: "Visible" }],
    fields: [
      { name: "question", label: "Question", type: "text", required: true }, { name: "answer", label: "Answer", type: "textarea", required: true },
      { name: "category", label: "Category", type: "text" }, { name: "sortOrder", label: "Order", type: "number" }, { name: "isVisible", label: "Visible", type: "checkbox" },
    ],
  },
  leadership: {
    key: "leadership", title: "Leadership", singular: "leader", workflow: "none",
    columns: [{ key: "name", label: "Name" }, { key: "role", label: "Role" }, { key: "isVisible", label: "Visible" }],
    fields: [
      { name: "name", label: "Name", type: "text", required: true }, { name: "role", label: "Role", type: "text", required: true },
      { name: "bio", label: "Bio", type: "textarea" }, { name: "imageUrl", label: "Photo URL", type: "url" },
      { name: "sortOrder", label: "Order", type: "number" }, { name: "isVisible", label: "Visible", type: "checkbox" },
    ],
  },
  sections: {
    key: "sections", title: "Home page sections", singular: "section", workflow: "none",
    intro: "The home page uses sections with page key 'home': key 'hero' (title and body shown in the banner) and key 'about'.",
    columns: [{ key: "pageKey", label: "Page" }, { key: "key", label: "Key" }, { key: "title", label: "Title" }, { key: "isVisible", label: "Visible" }],
    fields: [
      { name: "pageKey", label: "Page key", type: "text", required: true }, { name: "key", label: "Section key", type: "text", required: true },
      { name: "title", label: "Title", type: "text" }, { name: "body", label: "Body", type: "textarea" },
      { name: "data", label: "Extra data (JSON, optional)", type: "json" }, { name: "sortOrder", label: "Order", type: "number" }, { name: "isVisible", label: "Visible", type: "checkbox" },
    ],
  },
};

export const CONTENT_TRANSITIONS: Record<string, [string, string][]> = {
  DRAFT: [["IN_REVIEW", "Submit for review"], ["PUBLISHED", "Publish"], ["ARCHIVED", "Archive"]],
  IN_REVIEW: [["APPROVED", "Approve"], ["PUBLISHED", "Publish"], ["DRAFT", "Back to draft"], ["ARCHIVED", "Archive"]],
  APPROVED: [["PUBLISHED", "Publish"], ["DRAFT", "Back to draft"], ["ARCHIVED", "Archive"]],
  PUBLISHED: [["DRAFT", "Unpublish"], ["ARCHIVED", "Archive"]],
  ARCHIVED: [["DRAFT", "Restore to draft"]],
};
export const EVENT_TRANSITIONS_UI: Record<string, [string, string][]> = {
  DRAFT: [["PUBLISHED", "Publish"], ["ARCHIVED", "Archive"]],
  PUBLISHED: [["REGISTRATION_OPEN", "Open registration"], ["COMPLETED", "Mark completed"], ["DRAFT", "Unpublish"], ["ARCHIVED", "Archive"]],
  REGISTRATION_OPEN: [["REGISTRATION_CLOSED", "Close registration"], ["COMPLETED", "Mark completed"], ["PUBLISHED", "Back to published"]],
  REGISTRATION_CLOSED: [["REGISTRATION_OPEN", "Reopen registration"], ["COMPLETED", "Mark completed"]],
  COMPLETED: [["ARCHIVED", "Archive"]],
  ARCHIVED: [["DRAFT", "Restore to draft"]],
};
