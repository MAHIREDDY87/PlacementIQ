import { env } from '../config/env.js';

/** Emails "sent" while testing. */
export const outbox = [];

/** Outside production the message is printed instead, so everything can be tried without an email service. */
export const hasMailService = () => Boolean(env.brevoApiKey && env.mailFrom);
export const canSendMail = () => hasMailService() || !env.isProduction;

/** Sends through Brevo over HTTPS: free hosts such as Render block the usual mail ports. */
export async function sendMail({ to, subject, text, html }) {
  if (env.isTest) {
    if (outbox.isBroken) throw new Error('Broken for a test');
    return outbox.push({ to, subject, text });
  }
  if (!hasMailService()) return console.log(`\nEmail to ${to}\n${subject}\n${text}\n`);
  const response = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: { 'api-key': env.brevoApiKey, 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ sender: { name: 'PlacementIQ', email: env.mailFrom }, to: [{ email: to }], subject, textContent: text, htmlContent: html }),
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) throw new Error(`Brevo answered ${response.status}: ${(await response.text()).slice(0, 300)}`);
  return console.log('Email accepted by Brevo.');
}
