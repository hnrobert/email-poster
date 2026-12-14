/**
 * Full Power Automate Send Email (V2) example using `custom_send_email_example_full`.
 * Run: npx tsx docs/examples/send-email-full.ts
 */
import { EmailPoster } from '../../src/index'

async function main(): Promise<void> {
  const mail = new EmailPoster({
    postUrl: process.env.MAIL_WEBHOOK_URL ?? 'https://httpbin.org/post',
    preset: 'custom_send_email_example_full',
    fromAddress: 'noreply@example.com',
    recipients: { serialize: 'semicolon' },
    headers: { Authorization: 'Bearer ' + (process.env.MAIL_TOKEN ?? 'token') },
  })

  const res = await mail.send({
    to: ['alice@example.com', 'bob@example.com'],
    cc: ['lead@example.com'],
    bcc: ['audit@example.com'],
    replyTo: 'support@example.com',
    subject: 'Q4 Report',
    body: '<h2>Weekly Summary</h2><p>See the attached report.</p>',
    importance: 'High',
    sensitivity: 'Normal',
    attachments: [
      {
        filename: 'hello.txt',
        content: Buffer.from('Hello from email-poster!').toString('base64'),
        contentType: 'text/plain',
      },
    ],
  })

  console.log('sent:', res.messageId, '(status', res.status + ')')
}

main().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
