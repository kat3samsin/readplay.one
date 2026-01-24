import nodemailer from 'nodemailer';
import type { Transporter } from 'nodemailer';

let transporter: Transporter | null = null;

function getTransporter(): Transporter {
  if (transporter) return transporter;

  const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS } = process.env;

  if (!SMTP_HOST || !SMTP_USER || !SMTP_PASS) {
    throw new Error('SMTP configuration missing. Set SMTP_HOST, SMTP_USER, SMTP_PASS in .env');
  }

  transporter = nodemailer.createTransport({
    host: SMTP_HOST,
    port: parseInt(SMTP_PORT || '587'),
    secure: false,
    auth: {
      user: SMTP_USER,
      pass: SMTP_PASS
    }
  });

  return transporter;
}

export async function sendToKindle(epubBuffer: Buffer, filename: string): Promise<boolean> {
  const { KINDLE_EMAIL, SENDER_EMAIL } = process.env;

  if (!KINDLE_EMAIL) {
    throw new Error('KINDLE_EMAIL not configured in .env');
  }

  const transport = getTransporter();

  await transport.sendMail({
    from: SENDER_EMAIL || process.env.SMTP_USER,
    to: KINDLE_EMAIL,
    subject: 'convert',
    text: 'Sent from readlatr',
    attachments: [
      {
        filename: filename,
        content: epubBuffer
      }
    ]
  });

  return true;
}
