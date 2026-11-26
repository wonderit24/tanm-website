import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

export interface MailMessage { to: string; subject: string; text: string }

type Transporter = { sendMail: (m: Record<string, unknown>) => Promise<unknown> };

/**
 * Sends email via SMTP when SMTP_HOST is configured AND the optional `nodemailer` package is installed.
 * Otherwise reports SKIPPED (message bodies are never logged). Never throws into business logic.
 */
@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);
  private transporter: Transporter | null | undefined;

  constructor(private readonly config: ConfigService) {}

  get isConfigured(): boolean {
    return Boolean(this.config.get<string>('SMTP_HOST'));
  }

  private async getTransporter(): Promise<Transporter | null> {
    if (this.transporter !== undefined) return this.transporter;
    if (!this.isConfigured) return (this.transporter = null);
    try {
      const specifier = 'nodemailer';
      const nodemailer = (await import(specifier)) as {
        createTransport: (o: Record<string, unknown>) => Transporter;
      };
      const user = this.config.get<string>('SMTP_USER');
      this.transporter = nodemailer.createTransport({
        host: this.config.get<string>('SMTP_HOST'),
        port: Number(this.config.get<string>('SMTP_PORT') ?? 587),
        secure: this.config.get<string>('SMTP_SECURE') === 'true',
        auth: user ? { user, pass: this.config.get<string>('SMTP_PASSWORD') } : undefined,
      });
    } catch {
      this.logger.warn('SMTP_HOST is set but the "nodemailer" package is not installed; emails are skipped.');
      this.transporter = null;
    }
    return this.transporter;
  }

  async send(message: MailMessage): Promise<'SENT' | 'FAILED' | 'SKIPPED'> {
    const transporter = await this.getTransporter();
    if (!transporter) {
      this.logger.log(`Email not sent (SMTP not configured): "${message.subject}"`);
      return 'SKIPPED';
    }
    try {
      await transporter.sendMail({
        from: this.config.get<string>('MAIL_FROM') ?? 'TANM <no-reply@localhost>',
        to: message.to,
        subject: message.subject,
        text: message.text,
      });
      return 'SENT';
    } catch (error) {
      this.logger.error(`Email send failed: ${(error as Error).message}`);
      return 'FAILED';
    }
  }
}
