import twilio from 'twilio';

function getClient() {
  const sid   = process.env.TWILIO_ACCOUNT_SID;
  const token = process.env.TWILIO_AUTH_TOKEN;
  if (!sid || !token) return null;
  return twilio(sid, token);
}

const FROM = process.env.TWILIO_PHONE_NUMBER ?? '';

export async function sendBookingSms(opts: {
  to:          string;
  clientName:  string;
  tenantName:  string;
  serviceType: string;
  date:        string;
  startTime:   string;
}): Promise<void> {
  const client = getClient();
  if (!client || !opts.to) return;

  await client.messages.create({
    to:   opts.to,
    from: FROM,
    body: `✅ Confirmed! ${opts.serviceType} at ${opts.tenantName} on ${opts.date} at ${opts.startTime}. Reply STOP to opt out.`,
  });
}

export async function sendCancellationSms(opts: {
  to:          string;
  tenantName:  string;
  serviceType: string;
  date:        string;
  startTime:   string;
}): Promise<void> {
  const client = getClient();
  if (!client || !opts.to) return;

  await client.messages.create({
    to:   opts.to,
    from: FROM,
    body: `Cancelled: Your ${opts.serviceType} appointment at ${opts.tenantName} on ${opts.date} at ${opts.startTime} has been cancelled.`,
  });
}

export async function sendReminderSms(opts: {
  to:          string;
  tenantName:  string;
  serviceType: string;
  startTime:   string;
}): Promise<void> {
  const client = getClient();
  if (!client || !opts.to) return;

  await client.messages.create({
    to:   opts.to,
    from: FROM,
    body: `⏰ Reminder: ${opts.serviceType} at ${opts.tenantName} tomorrow at ${opts.startTime}. Reply STOP to opt out.`,
  });
}
