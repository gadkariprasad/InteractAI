import { config } from '../../config/env.js';
import type {
  NotificationChannel,
  NotificationLogRecord,
  ReminderRecord,
  UserProfile,
} from '../../schemas/domain.schema.js';
import type { DataRepository } from '../storage/repository.types.js';

interface ChannelDispatchOutcome {
  channel: NotificationChannel;
  recipient: string;
  provider: NotificationLogRecord['provider'];
  status: NotificationLogRecord['status'];
  errorMessage?: string;
}

async function sendEmailViaProvider(
  to: string,
  subject: string,
  body: string,
): Promise<Omit<ChannelDispatchOutcome, 'channel' | 'recipient'>> {
  if (config.resendApiKey) {
    try {
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${config.resendApiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: config.emailFrom,
          to: [to],
          subject,
          text: body,
        }),
      });
      if (res.ok) {
        return { provider: 'resend', status: 'sent' };
      }
      const errText = await res.text();
      return {
        provider: 'resend',
        status: 'failed',
        errorMessage: `Resend API error (${res.status}): ${errText.slice(0, 180)}`,
      };
    } catch (err) {
      return {
        provider: 'resend',
        status: 'failed',
        errorMessage: err instanceof Error ? err.message : 'Resend network error',
      };
    }
  }

  if (config.sendgridApiKey) {
    try {
      const res = await fetch('https://api.sendgrid.com/v3/mail/send', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${config.sendgridApiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          personalizations: [{ to: [{ email: to }] }],
          from: { email: config.emailFrom },
          subject,
          content: [{ type: 'text/plain', value: body }],
        }),
      });
      if (res.ok) {
        return { provider: 'sendgrid', status: 'sent' };
      }
      const errText = await res.text();
      return {
        provider: 'sendgrid',
        status: 'failed',
        errorMessage: `SendGrid error (${res.status}): ${errText.slice(0, 180)}`,
      };
    } catch (err) {
      return {
        provider: 'sendgrid',
        status: 'failed',
        errorMessage: err instanceof Error ? err.message : 'SendGrid network error',
      };
    }
  }

  if (config.notificationWebhookUrl.startsWith('http')) {
    try {
      const res = await fetch(config.notificationWebhookUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ channel: 'email', to, subject, body }),
      });
      if (res.ok) {
        return { provider: 'webhook', status: 'sent' };
      }
      return {
        provider: 'webhook',
        status: 'failed',
        errorMessage: `Webhook error (${res.status})`,
      };
    } catch (err) {
      return {
        provider: 'webhook',
        status: 'failed',
        errorMessage: err instanceof Error ? err.message : 'Webhook request failed',
      };
    }
  }

  // Honest Demo Simulator fallback when no live email provider keys are configured
  return { provider: 'demo_simulator', status: 'simulated' };
}

async function sendSmsViaProvider(
  to: string,
  body: string,
): Promise<Omit<ChannelDispatchOutcome, 'channel' | 'recipient'>> {
  const cleanPhone = to.trim();
  if (!cleanPhone) {
    return {
      provider: 'demo_simulator',
      status: 'failed',
      errorMessage: 'No recipient phone number provided for SMS delivery.',
    };
  }

  if (config.twilioAccountSid && config.twilioAuthToken && config.twilioFromNumber) {
    try {
      const url = `https://api.twilio.com/2010-04-01/Accounts/${config.twilioAccountSid}/Messages.json`;
      const auth = Buffer.from(`${config.twilioAccountSid}:${config.twilioAuthToken}`).toString(
        'base64',
      );
      const form = new URLSearchParams({
        To: cleanPhone,
        From: config.twilioFromNumber,
        Body: body,
      });
      const res = await fetch(url, {
        method: 'POST',
        headers: {
          Authorization: `Basic ${auth}`,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: form.toString(),
      });
      if (res.ok) {
        return { provider: 'twilio', status: 'sent' };
      }
      const errText = await res.text();
      return {
        provider: 'twilio',
        status: 'failed',
        errorMessage: `Twilio error (${res.status}): ${errText.slice(0, 180)}`,
      };
    } catch (err) {
      return {
        provider: 'twilio',
        status: 'failed',
        errorMessage: err instanceof Error ? err.message : 'Twilio network error',
      };
    }
  }

  if (config.notificationWebhookUrl.startsWith('http')) {
    try {
      const res = await fetch(config.notificationWebhookUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ channel: 'sms', to: cleanPhone, body }),
      });
      if (res.ok) {
        return { provider: 'webhook', status: 'sent' };
      }
      return {
        provider: 'webhook',
        status: 'failed',
        errorMessage: `Webhook error (${res.status})`,
      };
    } catch (err) {
      return {
        provider: 'webhook',
        status: 'failed',
        errorMessage: err instanceof Error ? err.message : 'Webhook request failed',
      };
    }
  }

  return { provider: 'demo_simulator', status: 'simulated' };
}

export async function dispatchReminderNotifications(
  repo: DataRepository,
  userId: string,
  reminder: ReminderRecord,
  profile: UserProfile | null,
): Promise<{
  reminder: ReminderRecord;
  logs: NotificationLogRecord[];
}> {
  const channels: NotificationChannel[] =
    Array.isArray(reminder.channels) && reminder.channels.length > 0
      ? reminder.channels
      : ['in_app'];

  const recipientEmail = (reminder.recipient_email || profile?.email || '').trim();
  const recipientPhone = (
    reminder.recipient_phone ||
    profile?.notification_preferences?.phoneNumber ||
    ''
  ).trim();

  const formattedTime = new Date(reminder.reminder_datetime).toLocaleString('en-US', {
    timeZone: profile?.timezone || 'UTC',
    dateStyle: 'medium',
    timeStyle: 'short',
  });

  const subject = `InteractAI Reminder: ${reminder.title}`;
  const body = `Hi ${profile?.full_name || 'there'}, this is your InteractAI reminder: "${reminder.title}" scheduled for ${formattedTime}.`;

  const logs: NotificationLogRecord[] = [];
  let hasSent = false;
  let hasSimulated = false;
  let hasFailed = false;

  for (const ch of channels) {
    if (ch === 'in_app') {
      const log = await repo.addNotificationLog(userId, {
        reminder_id: reminder.id,
        channel: 'in_app',
        recipient: profile?.full_name || 'In-App Banner',
        subject,
        body,
        provider: 'in_app',
        status: 'sent',
      });
      logs.push(log);
      hasSent = true;
    } else if (ch === 'email') {
      if (!recipientEmail) {
        const log = await repo.addNotificationLog(userId, {
          reminder_id: reminder.id,
          channel: 'email',
          recipient: 'Missing email',
          subject,
          body,
          provider: 'demo_simulator',
          status: 'failed',
          error_message: 'No recipient email configured.',
        });
        logs.push(log);
        hasFailed = true;
        continue;
      }
      const outcome = await sendEmailViaProvider(recipientEmail, subject, body);
      const log = await repo.addNotificationLog(userId, {
        reminder_id: reminder.id,
        channel: 'email',
        recipient: recipientEmail,
        subject,
        body,
        provider: outcome.provider,
        status: outcome.status,
        error_message: outcome.errorMessage ?? null,
      });
      logs.push(log);
      if (outcome.status === 'sent') hasSent = true;
      else if (outcome.status === 'simulated') hasSimulated = true;
      else hasFailed = true;
    } else if (ch === 'sms') {
      const outcome = await sendSmsViaProvider(recipientPhone, `InteractAI: ${reminder.title} (${formattedTime})`);
      const log = await repo.addNotificationLog(userId, {
        reminder_id: reminder.id,
        channel: 'sms',
        recipient: recipientPhone || 'Missing phone number',
        subject: 'SMS Alert',
        body: `InteractAI: ${reminder.title} (${formattedTime})`,
        provider: outcome.provider,
        status: outcome.status,
        error_message: outcome.errorMessage ?? null,
      });
      logs.push(log);
      if (outcome.status === 'sent') hasSent = true;
      else if (outcome.status === 'simulated') hasSimulated = true;
      else hasFailed = true;
    }
  }

  const deliveryStatus: ReminderRecord['delivery_status'] = hasSent && !hasSimulated && !hasFailed
    ? 'sent'
    : hasSimulated
      ? 'simulated'
      : hasFailed
        ? 'failed'
        : 'sent';

  const updated =
    (await repo.updateReminder(userId, reminder.id, {
      dispatched_at: new Date().toISOString(),
      delivery_status: deliveryStatus,
    })) ?? reminder;

  return { reminder: updated, logs };
}

export async function processDueRemindersForUser(
  repo: DataRepository,
  userId: string,
): Promise<{
  dueReminders: ReminderRecord[];
  dispatchedLogs: NotificationLogRecord[];
}> {
  const nowMs = Date.now();
  const [reminders, profile] = await Promise.all([
    repo.listReminders(userId),
    repo.getProfile(userId),
  ]);

  const due = reminders.filter(
    (r) => r.status === 'upcoming' && new Date(r.reminder_datetime).getTime() <= nowMs,
  );

  const dispatchedLogs: NotificationLogRecord[] = [];
  for (const rem of due) {
    if (!rem.dispatched_at) {
      const needsExternal =
        rem.channels?.includes('email') ||
        rem.channels?.includes('sms') ||
        rem.channels?.includes('in_app');
      if (needsExternal) {
        const result = await dispatchReminderNotifications(repo, userId, rem, profile);
        dispatchedLogs.push(...result.logs);
      }
    }
  }

  const refreshed = await repo.listReminders(userId);
  const dueAfter = refreshed.filter(
    (r) => r.status === 'upcoming' && new Date(r.reminder_datetime).getTime() <= nowMs,
  );

  return { dueReminders: dueAfter, dispatchedLogs };
}

export async function sendTestChannelNotification(
  repo: DataRepository,
  userId: string,
  channel: 'email' | 'sms',
  recipientOverride?: string,
): Promise<NotificationLogRecord> {
  const profile = await repo.getProfile(userId);
  const target =
    recipientOverride?.trim() ||
    (channel === 'email'
      ? profile?.email || ''
      : profile?.notification_preferences?.phoneNumber || '');

  const subject = 'InteractAI Test Notification';
  const body = `Hi ${profile?.full_name || 'there'}, your ${channel.toUpperCase()} reminder channel is active and verified!`;

  if (channel === 'email') {
    const outcome = target
      ? await sendEmailViaProvider(target, subject, body)
      : { provider: 'demo_simulator' as const, status: 'failed' as const, errorMessage: 'No email address available.' };
    return repo.addNotificationLog(userId, {
      reminder_id: null,
      channel: 'email',
      recipient: target || 'Missing email',
      subject,
      body,
      provider: outcome.provider,
      status: outcome.status,
      error_message: outcome.errorMessage ?? null,
    });
  }

  const outcome = await sendSmsViaProvider(target, `InteractAI Test: Your SMS reminders are active!`);
  return repo.addNotificationLog(userId, {
    reminder_id: null,
    channel: 'sms',
    recipient: target || 'Missing phone number',
    subject: 'SMS Verification',
    body: 'InteractAI Test: Your SMS reminders are active!',
    provider: outcome.provider,
    status: outcome.status,
    error_message: outcome.errorMessage ?? null,
  });
}
