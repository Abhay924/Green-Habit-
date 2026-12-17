import nodemailer from 'nodemailer';
import { env } from '../../config/env';
import { logger } from '../../common/logger';

const transporter = env.SMTP_HOST
  ? nodemailer.createTransport({
      host: env.SMTP_HOST,
      port: env.SMTP_PORT,
      secure: env.SMTP_PORT === 465,
      auth: env.SMTP_USER ? { user: env.SMTP_USER, pass: env.SMTP_PASS } : undefined,
    })
  : null;

export class EmailService {
  async sendMail(to: string, subject: string, html: string) {
    if (!transporter) {
      logger.info({ to, subject }, '[EmailService] SMTP not configured; email logged in dev mode');
      return { queued: false, devLogged: true };
    }

    const info = await transporter.sendMail({
      from: env.EMAIL_FROM,
      to,
      subject,
      html,
    });
    return { queued: true, messageId: info.messageId };
  }

  async sendPasswordReset(email: string, resetToken: string) {
    const html = `
      <h2>Green Habit Password Reset</h2>
      <p>Use this one-time reset token within 15 minutes:</p>
      <p><strong>${resetToken}</strong></p>
      <p>If you did not request this, ignore this email.</p>
    `;
    return this.sendMail(email, 'Green Habit – Password Recovery', html);
  }

  async sendCertificateIssued(email: string, name: string, certNumber: string) {
    const html = `
      <h2>Congratulations ${name}!</h2>
      <p>Your verified Green Habit Impact Certificate has been issued.</p>
      <p>Certificate ID: <strong>${certNumber}</strong></p>
    `;
    return this.sendMail(email, 'Your Verified Green Habit Certificate', html);
  }
}
