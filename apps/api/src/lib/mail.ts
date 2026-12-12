/**
 * Sends email through Brevo's free plan (300 emails a day). Without BREVO_API_KEY and MAIL_FROM,
 * email is off and the website tells people to ask an admin for a reset link instead.
 */
export interface Mail {
  to: string
  subject: string
  text: string
}
type Sender = (mail: Mail) => Promise<void>

let sender: Sender | null = null

export function configureMail(opts: { apiKey?: string; from?: string; fromName?: string }) {
  if (!opts.apiKey || !opts.from) {
    sender = null
    return
  }
  sender = async (mail) => {
    const res = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: { 'api-key': opts.apiKey!, 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify({ sender: { email: opts.from, name: opts.fromName || 'CommunityHub' }, to: [{ email: mail.to }], subject: mail.subject, textContent: mail.text }),
      signal: AbortSignal.timeout(10_000),
    })
    if (!res.ok) throw new Error(`Email not sent (Brevo ${res.status})`)
  }
}

/** Tests use this to catch emails instead of sending them. */
export const useMailSender = (fn: Sender | null) => {
  sender = fn
}
export const mailEnabled = () => sender !== null
export async function sendMail(mail: Mail) {
  if (!sender) throw new Error('Email is not set up')
  await sender(mail)
}
