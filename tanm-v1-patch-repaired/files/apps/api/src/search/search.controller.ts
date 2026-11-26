import { BadRequestException, Controller, Get, Query } from '@nestjs/common';
import { EVENT_PUBLIC_STATUSES } from '../common/constants.js';
import { RateLimit } from '../common/rate-limit.guard.js';
import { PrismaService } from '../prisma.service.js';

export interface SearchHit { type: string; title: string; summary: string | null; url: string }

const ci = (q: string) => ({ contains: q, mode: 'insensitive' as const });
const clip = (s: string | null | undefined) => (s ? (s.length > 160 ? `${s.slice(0, 160)}\u2026` : s) : null);

/** Searches PUBLISHED / public content only. Restricted resource bodies are never searched. */
@Controller('search')
export class SearchController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  @RateLimit(30, 60)
  async search(@Query('q') raw?: string): Promise<{ query: string; hits: SearchHit[] }> {
    const q = (raw ?? '').trim();
    if (q.length < 2 || q.length > 100) throw new BadRequestException('Search text must be 2 to 100 characters');
    const [ministries, events, media, resources, pages, campaigns, series, testimonies] = await Promise.all([
      this.prisma.ministry.findMany({ where: { isActive: true, OR: [{ name: ci(q) }, { summary: ci(q) }] }, take: 5, select: { slug: true, name: true, summary: true } }),
      this.prisma.event.findMany({ where: { status: { in: EVENT_PUBLIC_STATUSES }, OR: [{ title: ci(q) }, { description: ci(q) }, { location: ci(q) }] }, take: 5, select: { slug: true, title: true, description: true } }),
      this.prisma.mediaItem.findMany({ where: { status: 'PUBLISHED', OR: [{ title: ci(q) }, { description: ci(q) }, { speaker: ci(q) }, { topic: ci(q) }, { scripture: ci(q) }] }, take: 5, select: { slug: true, title: true, description: true } }),
      this.prisma.resource.findMany({ where: { status: 'PUBLISHED', access: 'PUBLIC', OR: [{ title: ci(q) }, { summary: ci(q) }] }, take: 5, select: { slug: true, title: true, summary: true } }),
      this.prisma.page.findMany({ where: { status: 'PUBLISHED', OR: [{ title: ci(q) }, { body: ci(q) }] }, take: 5, select: { slug: true, title: true, seoDescription: true } }),
      this.prisma.campaign.findMany({ where: { status: 'PUBLISHED', OR: [{ title: ci(q) }, { description: ci(q) }] }, take: 5, select: { slug: true, title: true, description: true } }),
      this.prisma.series.findMany({ where: { status: 'PUBLISHED', OR: [{ title: ci(q) }, { description: ci(q) }] }, take: 5, select: { slug: true, title: true, description: true } }),
      this.prisma.testimony.findMany({ where: { status: 'PUBLISHED', OR: [{ title: ci(q) }, { body: ci(q) }] }, take: 5, select: { slug: true, title: true, body: true } }),
    ]);
    const hits: SearchHit[] = [
      ...ministries.map((m) => ({ type: 'Ministry', title: m.name, summary: clip(m.summary), url: `/ministries/${m.slug}` })),
      ...events.map((e) => ({ type: 'Event', title: e.title, summary: clip(e.description), url: `/events/${e.slug}` })),
      ...media.map((m) => ({ type: 'Media', title: m.title, summary: clip(m.description), url: `/media/${m.slug}` })),
      ...resources.map((r) => ({ type: 'Resource', title: r.title, summary: clip(r.summary), url: `/resources/${r.slug}` })),
      ...pages.map((p) => ({ type: 'Page', title: p.title, summary: clip(p.seoDescription), url: `/p/${p.slug}` })),
      ...campaigns.map((c) => ({ type: 'Campaign', title: c.title, summary: clip(c.description), url: `/campaigns/${c.slug}` })),
      ...series.map((s) => ({ type: 'Series', title: s.title, summary: clip(s.description), url: `/series/${s.slug}` })),
      ...testimonies.map((t) => ({ type: 'Testimony', title: t.title, summary: clip(t.body), url: '/testimonies' })),
    ];
    return { query: q, hits };
  }
}
