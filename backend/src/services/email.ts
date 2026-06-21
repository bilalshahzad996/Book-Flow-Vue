import { Resend } from 'resend';

const resend = new Resend(process.env.RESEND_API_KEY);
const FROM   = process.env.EMAIL_FROM ?? 'BookFlow <noreply@example.com>';

interface BookingEmailOptions {
  to:          string;
  clientName:  string;
  tenantName:  string;
  serviceType: string;
  startTime:   string;
  endTime:     string;
  date:        string;
  notes?:      string;
  cancelUrl?:  string;
}

export async function sendBookingConfirmation(opts: BookingEmailOptions): Promise<void> {
  if (!process.env.RESEND_API_KEY) return;

  await resend.emails.send({
    from:    FROM,
    to:      opts.to,
    subject: `Booking confirmed — ${opts.serviceType} at ${opts.tenantName}`,
    html: `
<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><title>Booking Confirmed</title></head>
<body style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;background:#f0f9ff;margin:0;padding:32px 16px;">
  <div style="max-width:560px;margin:0 auto;background:#fff;border-radius:16px;overflow:hidden;box-shadow:0 4px 24px rgba(14,165,233,0.12);">
    <div style="background:linear-gradient(135deg,#0ea5e9,#0369a1);padding:28px 32px;">
      <h1 style="color:white;margin:0;font-size:22px;font-weight:800;">Booking Confirmed ✓</h1>
      <p style="color:rgba(255,255,255,0.8);margin:6px 0 0;font-size:14px;">${opts.tenantName}</p>
    </div>
    <div style="padding:28px 32px;">
      <p style="color:#0c4a6e;font-size:16px;margin:0 0 20px;">Hi ${opts.clientName},</p>
      <p style="color:#334155;font-size:14px;margin:0 0 24px;">Your appointment has been confirmed. Here are your booking details:</p>
      <table style="width:100%;border-collapse:collapse;font-size:14px;">
        <tr>
          <td style="padding:10px 0;color:#64748b;border-bottom:1px solid #f1f5f9;width:40%">Service</td>
          <td style="padding:10px 0;color:#0f172a;font-weight:600;border-bottom:1px solid #f1f5f9;">${opts.serviceType}</td>
        </tr>
        <tr>
          <td style="padding:10px 0;color:#64748b;border-bottom:1px solid #f1f5f9;">Date</td>
          <td style="padding:10px 0;color:#0f172a;font-weight:600;border-bottom:1px solid #f1f5f9;">${opts.date}</td>
        </tr>
        <tr>
          <td style="padding:10px 0;color:#64748b;border-bottom:1px solid #f1f5f9;">Time</td>
          <td style="padding:10px 0;color:#0f172a;font-weight:600;border-bottom:1px solid #f1f5f9;">${opts.startTime} – ${opts.endTime}</td>
        </tr>
        ${opts.notes ? `<tr><td style="padding:10px 0;color:#64748b;">Notes</td><td style="padding:10px 0;color:#0f172a;">${opts.notes}</td></tr>` : ''}
      </table>
      ${opts.cancelUrl ? `<p style="margin-top:24px;font-size:13px;color:#94a3b8;">Need to cancel? <a href="${opts.cancelUrl}" style="color:#0ea5e9;">Click here</a></p>` : ''}
    </div>
    <div style="background:#f8fafc;padding:16px 32px;text-align:center;">
      <p style="color:#94a3b8;font-size:12px;margin:0;">Sent by BookFlow · Scheduling made simple</p>
    </div>
  </div>
</body>
</html>`,
  });
}

export async function sendCancellationNotice(opts: {
  to: string; clientName: string; tenantName: string;
  serviceType: string; date: string; startTime: string;
}): Promise<void> {
  if (!process.env.RESEND_API_KEY) return;

  await resend.emails.send({
    from:    FROM,
    to:      opts.to,
    subject: `Booking cancelled — ${opts.serviceType} at ${opts.tenantName}`,
    html: `
<html><body style="font-family:-apple-system,sans-serif;padding:32px;background:#f8fafc;">
  <div style="max-width:480px;margin:0 auto;background:#fff;border-radius:12px;padding:28px;border:1px solid #e2e8f0;">
    <h2 style="color:#dc2626;margin:0 0 16px;">Booking Cancelled</h2>
    <p style="color:#334155;">Hi ${opts.clientName}, your <strong>${opts.serviceType}</strong> appointment on <strong>${opts.date}</strong> at <strong>${opts.startTime}</strong> has been cancelled.</p>
    <p style="color:#64748b;font-size:13px;">If this was a mistake, please rebook through our booking page.</p>
  </div>
</body></html>`,
  });
}

export async function sendBookingReminder(opts: BookingEmailOptions): Promise<void> {
  if (!process.env.RESEND_API_KEY) return;

  await resend.emails.send({
    from:    FROM,
    to:      opts.to,
    subject: `Reminder: ${opts.serviceType} tomorrow at ${opts.startTime}`,
    html: `
<html><body style="font-family:-apple-system,sans-serif;padding:32px;background:#f0f9ff;">
  <div style="max-width:480px;margin:0 auto;background:#fff;border-radius:12px;padding:28px;border:1px solid rgba(14,165,233,0.2);">
    <h2 style="color:#0369a1;margin:0 0 16px;">⏰ Appointment Reminder</h2>
    <p style="color:#334155;">Hi ${opts.clientName}, just a reminder about your upcoming appointment:</p>
    <p style="background:#f0f9ff;border-radius:8px;padding:16px;color:#0c4a6e;font-weight:600;">
      ${opts.serviceType} · ${opts.date} · ${opts.startTime}
    </p>
    <p style="color:#64748b;font-size:13px;">See you at ${opts.tenantName}!</p>
  </div>
</body></html>`,
  });
}
