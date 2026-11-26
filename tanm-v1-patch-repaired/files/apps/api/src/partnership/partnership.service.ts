import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { AuditService } from '../audit/audit.service.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { PrismaService } from '../prisma.service.js';
import { PARTNERSHIP_REVIEW_STATUSES } from './dto/review-partnership-application.dto.js';

@Injectable()
export class PartnershipService {
  // audit + notifications are optional so the service can still be constructed with only Prisma (unit tests).
  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly audit?: AuditService,
    @Optional() private readonly notifications?: NotificationsService,
  ) {}

  async submitApplication(applicantId: string, motivation?: string) {
    const activeStatuses = ['SUBMITTED', 'UNDER_REVIEW', 'REQUIRES_INFORMATION', 'APPROVED'];
    const select = { id: true, applicantId: true, status: true, motivation: true, submittedAt: true, createdAt: true } as const;

    // Legacy path (service constructed without audit collaborators, as in the original unit tests).
    if (!this.audit) {
      const existingApplication = await this.prisma.partnershipApplication.findFirst({
        where: { applicantId, status: { in: activeStatuses } },
        select: { id: true },
      });
      if (existingApplication) throw new ConflictException('You already have an active partnership application');
      return this.prisma.partnershipApplication.create({
        data: { applicantId, motivation: motivation?.trim() || null, status: 'SUBMITTED' },
        select,
      });
    }

    const audit = this.audit;
    const { created, notificationId } = await this.prisma.$transaction(async (tx) => {
      // Touch the applicant's row first: this takes a row lock so two simultaneous submissions by the same
      // person are serialised and the duplicate check below cannot be raced.
      await tx.user.update({ where: { id: applicantId }, data: { updatedAt: new Date() } });
      const existing = await tx.partnershipApplication.findFirst({
        where: { applicantId, status: { in: activeStatuses } },
        select: { id: true },
      });
      if (existing) throw new ConflictException('You already have an active partnership application');
      const created = await tx.partnershipApplication.create({
        data: { applicantId, motivation: motivation?.trim() || null, status: 'SUBMITTED' },
        select,
      });
      await audit.recordTx(tx, {
        actorId: applicantId, action: 'partnership.application_submitted',
        entityType: 'PartnershipApplication', entityId: created.id, newState: { status: 'SUBMITTED' },
      });
      const notificationId = this.notifications
        ? await this.notifications.createInTx(tx, {
            userId: applicantId, type: 'PARTNERSHIP', title: 'Partnership application received',
            body: 'Thank you for applying to partner with TANM. We will review your application and update you here.',
            linkUrl: '/partner', email: true,
          })
        : null;
      return { created, notificationId };
    });
    if (notificationId) await this.notifications?.deliverEmails([notificationId]); // only after the commit
    return created;
  }

  async findMyApplications(applicantId: string) {
    return this.prisma.partnershipApplication.findMany({
      where: { applicantId },
      orderBy: { submittedAt: 'desc' },
      select: {
        id: true,
        status: true,
        motivation: true,
        submittedAt: true,
        reviewedAt: true,
        reviewNotes: true,
        createdAt: true,
        updatedAt: true,
      },
    });
  }

  /** Officer view of applications, with applicant contact details. */
  async listApplications(status: string | undefined, skip: number, take: number) {
    const where = status ? { status } : {};
    const [items, total] = await Promise.all([
      this.prisma.partnershipApplication.findMany({
        where, skip, take, orderBy: { submittedAt: 'desc' },
        select: {
          id: true, status: true, motivation: true, submittedAt: true, reviewedAt: true, reviewNotes: true,
          applicant: { select: { id: true, email: true, firstName: true, lastName: true, phone: true } },
          reviewer: { select: { id: true, email: true, firstName: true, lastName: true } },
        },
      }),
      this.prisma.partnershipApplication.count({ where }),
    ]);
    return { items, total };
  }

  async reviewApplication(
    applicationId: string,
    reviewerId: string,
    status: (typeof PARTNERSHIP_REVIEW_STATUSES)[number],
    reviewNotes?: string,
  ) {
    const messages: Record<string, string> = {
      APPROVED: 'Your partnership application has been approved. Welcome to the TANM partner family!',
      DECLINED: 'Your partnership application was not approved at this time.',
      REQUIRES_INFORMATION: 'We need a little more information for your partnership application. Please check the notes.',
      UNDER_REVIEW: 'Your partnership application is now under review.',
    };

    // The status change, reviewer details, partner creation, mandatory audit entry and the in-app
    // notification are ONE transaction. If any step throws, none of them is kept.
    const outcome = await this.prisma.$transaction(async (tx) => {
      const application =
        await tx.partnershipApplication.findUnique({
          where: { id: applicationId },
          select: {
            id: true,
            applicantId: true,
            status: true,
          },
        });

      if (!application) {
        throw new NotFoundException(
          'Partnership application not found',
        );
      }

      // Separation of duties: nobody may decide their own application.
      if (application.applicantId === reviewerId) {
        throw new ForbiddenException('You cannot review your own partnership application');
      }

      const allowedTransitions: Record<string, string[]> = {
        SUBMITTED: [
          'UNDER_REVIEW',
          'REQUIRES_INFORMATION',
          'APPROVED',
          'DECLINED',
        ],
        UNDER_REVIEW: [
          'REQUIRES_INFORMATION',
          'APPROVED',
          'DECLINED',
        ],
        REQUIRES_INFORMATION: [
          'UNDER_REVIEW',
          'APPROVED',
          'DECLINED',
        ],
      };

      if (!allowedTransitions[application.status]?.includes(status)) {
        throw new ConflictException(
          `Cannot change application status from ${application.status} to ${status}`,
        );
      }

      const data = {
        status,
        reviewerId,
        reviewedAt: new Date(),
        reviewNotes: reviewNotes?.trim() || null,
      };
      const select = {
        id: true,
        applicantId: true,
        status: true,
        reviewerId: true,
        reviewedAt: true,
        reviewNotes: true,
        updatedAt: true,
      } as const;

      let updatedApplication;
      if (this.audit) {
        // Production wiring: compare-and-set on the status we just read, so two reviewers acting at the same
        // moment cannot both succeed (e.g. one approving while another declines).
        const claimed = await tx.partnershipApplication.updateMany({
          where: { id: applicationId, status: application.status },
          data,
        });
        if (claimed.count !== 1) {
          throw new ConflictException('This application was changed by someone else. Please refresh.');
        }
        updatedApplication = await tx.partnershipApplication.findUniqueOrThrow({ where: { id: applicationId }, select });
      } else {
        // Original behaviour, kept byte-for-byte compatible for the existing unit tests (service built without audit).
        updatedApplication = await tx.partnershipApplication.update({ where: { id: applicationId }, data, select });
      }

      if (status === 'APPROVED') {
        try {
          await tx.partner.create({
            data: {
              userId: application.applicantId,
              applicationId: application.id,
            },
          });
        } catch (error) {
          if ((error as { code?: string }).code === 'P2002') {
            throw new ConflictException('A partner record already exists for this applicant');
          }
          throw error;
        }
      }

      if (this.audit) {
        await this.audit.recordTx(tx, {
          actorId: reviewerId, action: `partnership.application_${status.toLowerCase()}`,
          entityType: 'PartnershipApplication', entityId: applicationId,
          previousState: { status: application.status }, newState: { status },
        });
      }
      const notificationId = this.notifications
        ? await this.notifications.createInTx(tx, {
            userId: application.applicantId, type: 'PARTNERSHIP',
            title: 'Partnership application update', body: messages[status] ?? 'Your application status changed.',
            linkUrl: '/partner', email: true,
          })
        : null;

      return { updatedApplication, notificationId };
    });

    if (outcome.notificationId) await this.notifications?.deliverEmails([outcome.notificationId]); // after commit only
    return outcome.updatedApplication;
  }
}
