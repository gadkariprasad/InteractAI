import fs from 'node:fs/promises';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

process.env.VITEST = 'true';

// Isolate demo storage in a temp folder on D:\ (or OS temp) during tests
const tempDemoDir = path.join('D:\\.tmp', `interactai-test-${Date.now()}`);

let server: http.Server;
let baseUrl: string;

async function api(
  urlPath: string,
  opts: RequestInit = {},
  token?: string,
): Promise<{ status: number; json: Record<string, unknown> }> {
  const headers = new Headers(opts.headers);
  if (opts.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  const res = await fetch(`${baseUrl}${urlPath}`, { ...opts, headers });
  const text = await res.text();
  const json = text ? (JSON.parse(text) as Record<string, unknown>) : {};
  return { status: res.status, json };
}

describe('InteractAI End-to-End Backend & Hackathon Demo Suite', () => {
  let demoToken = '';
  let userBToken = '';
  let conversationId = '';

  beforeAll(async () => {
    const { config } = await import('../config/env.js');
    config.demoDataDir = tempDemoDir;

    const { createApp } = await import('../server.js');
    const app = createApp();
    await new Promise<void>((resolve) => {
      server = app.listen(0, () => {
        const addr = server.address();
        const port = typeof addr === 'object' && addr ? addr.port : 4001;
        baseUrl = `http://127.0.0.1:${port}/api`;
        resolve();
      });
    });
  });

  afterAll(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await fs.rm(tempDemoDir, { recursive: true, force: true }).catch(() => undefined);
  });

  it('reports system status honestly on /api/health', async () => {
    const { status, json } = await api('/health');
    expect(status).toBe(200);
    expect(json.status).toBe('ok');
    expect(['demo', 'hybrid', 'live']).toContain(json.mode);
  });

  it('authenticates via Demo Login and creates isolated user accounts', async () => {
    const demoRes = await api('/auth/demo-login', { method: 'POST' });
    expect(demoRes.status).toBe(200);
    expect(typeof demoRes.json.accessToken).toBe('string');
    demoToken = demoRes.json.accessToken as string;

    const signupB = await api('/auth/signup', {
      method: 'POST',
      body: JSON.stringify({
        email: `userb-${Date.now()}@example.com`,
        password: 'password123',
        fullName: 'User Bravo',
      }),
    });
    expect(signupB.status).toBe(201);
    userBToken = signupB.json.accessToken as string;
  });

  it('rejects unapproved actions and requires explicit confirmation for destructive actions', async () => {
    const unapproved = await api(
      '/actions/execute',
      {
        method: 'POST',
        body: JSON.stringify({
          actionName: 'drop_database_tables',
          arguments: {},
          confirmed: true,
        }),
      },
      demoToken,
    );
    expect(unapproved.status).toBe(403);

    const unconfirmedDelete = await api(
      '/actions/execute',
      {
        method: 'POST',
        body: JSON.stringify({
          actionName: 'delete_task',
          arguments: { id: '20000000-0000-4000-8000-000000000001' },
          confirmed: false,
        }),
      },
      demoToken,
    );
    expect(unconfirmedDelete.status).toBe(409);
  });

  it('executes the full 10-step Hackathon Demo Scenario with persistence & prioritization', async () => {
    const convRes = await api(
      '/conversations',
      { method: 'POST', body: JSON.stringify({ title: 'Hackathon Demo' }) },
      demoToken,
    );
    expect(convRes.status).toBe(201);
    conversationId = (convRes.json.conversation as { id: string }).id;

    // Step 2-5: Multi-task natural language planning prompt
    const interactRes = await api(
      '/ai/interact',
      {
        method: 'POST',
        body: JSON.stringify({
          conversationId,
          timezone: 'Asia/Kolkata',
          tzOffsetMinutes: -330,
          prompt:
            'I have to complete my DSA assignment, revise mathematics and prepare for my hackathon presentation tomorrow.',
        }),
      },
      demoToken,
    );
    expect(interactRes.status).toBe(200);
    const aiResp = interactRes.json.response as {
      status: string;
      requires_confirmation: boolean;
      ui: { type: string; data: { tasks: Array<{ title: string; priority: string }> } };
      action: { name: string; arguments: { tasks: Array<Record<string, unknown>> } };
    };
    expect(aiResp.status).toBe('requires_confirmation');
    expect(aiResp.requires_confirmation).toBe(true);
    expect(aiResp.ui.type).toBe('daily_planner');
    expect(aiResp.action.name).toBe('create_tasks_batch');
    expect(aiResp.ui.data.tasks.length).toBe(3);

    // Step 6-7: User boosts DSA assignment priority to urgent and confirms plan
    const modifiedTasks = aiResp.action.arguments.tasks.map((t) =>
      String(t.title).toLowerCase().includes('dsa') ? { ...t, priority: 'urgent' } : t,
    );

    const execRes = await api(
      '/actions/execute',
      {
        method: 'POST',
        body: JSON.stringify({
          actionName: 'create_tasks_batch',
          arguments: { tasks: modifiedTasks },
          confirmed: true,
          conversationId,
        }),
      },
      demoToken,
    );
    expect(execRes.status).toBe(200);
    expect(execRes.json.success).toBe(true);

    // Step 8: Verify tasks saved in storage and isolated from User Bravo
    const tasksA = await api('/tasks', {}, demoToken);
    expect(tasksA.status).toBe(200);
    const listA = tasksA.json.tasks as Array<{ title: string; priority: string }>;
    const dsaTask = listA.find((t) => t.title.toLowerCase().includes('dsa'));
    expect(dsaTask?.priority).toBe('urgent');

    const tasksB = await api('/tasks', {}, userBToken);
    expect((tasksB.json.tasks as unknown[]).length).toBe(0);

    // Step 9-10: Contextual recommendation query retrieves saved tasks
    const recommendRes = await api(
      '/ai/interact',
      {
        method: 'POST',
        body: JSON.stringify({
          conversationId,
          timezone: 'Asia/Kolkata',
          prompt: 'What should I work on first?',
        }),
      },
      demoToken,
    );
    expect(recommendRes.status).toBe(200);
    const recPayload = recommendRes.json.response as {
      intent: string;
      message: string;
      ui: { type: string; data: { topTask?: { title: string; priority: string } } };
    };
    expect(recPayload.intent).toBe('prioritize_tasks');
    expect(recPayload.ui.type).toBe('summary_card');
    expect(recPayload.ui.data.topTask?.title.toLowerCase()).toContain('dsa');
    expect(recPayload.ui.data.topTask?.priority).toBe('urgent');
  });

  it('handles follow-up context ("Make its priority high"), reminders, notes, and general Q&A', async () => {
    // Follow-up context
    const createRes = await api(
      '/ai/interact',
      {
        method: 'POST',
        body: JSON.stringify({
          conversationId,
          prompt: 'Create a task to study graph algorithms',
        }),
      },
      demoToken,
    );
    expect(createRes.status).toBe(200);

    const followUp = await api(
      '/ai/interact',
      {
        method: 'POST',
        body: JSON.stringify({
          conversationId,
          prompt: 'Make its priority high',
        }),
      },
      demoToken,
    );
    expect(followUp.status).toBe(200);
    expect((followUp.json.response as { status: string }).status).toBe('executed');
    expect((followUp.json.response as { message: string }).message).toContain('priority: high');

    // Missing info clarification for reminder
    const remAsk = await api(
      '/ai/interact',
      {
        method: 'POST',
        body: JSON.stringify({
          conversationId,
          timezone: 'Asia/Kolkata',
          prompt: 'Remind me to complete my DSA assignment tomorrow',
        }),
      },
      demoToken,
    );
    expect(remAsk.status).toBe(200);
    expect((remAsk.json.response as { status: string }).status).toBe('needs_clarification');

    const remTime = await api(
      '/ai/interact',
      {
        method: 'POST',
        body: JSON.stringify({
          conversationId,
          timezone: 'Asia/Kolkata',
          prompt: '5:30 PM',
        }),
      },
      demoToken,
    );
    expect(remTime.status).toBe(200);
    expect((remTime.json.response as { status: string }).status).toBe('requires_confirmation');
    expect((remTime.json.response as { action: { name: string } }).action.name).toBe(
      'create_reminder',
    );

    // General question without unnecessary task forms
    const qaRes = await api(
      '/ai/interact',
      {
        method: 'POST',
        body: JSON.stringify({
          conversationId,
          prompt: 'Explain artificial intelligence.',
        }),
      },
      demoToken,
    );
    expect(qaRes.status).toBe(200);
    const qaPayload = qaRes.json.response as {
      requires_confirmation: boolean;
      ui: { type: string };
    };
    expect(qaPayload.requires_confirmation).toBe(false);
    expect(qaPayload.ui.type).toBe('text_card');
  });

  it('calculates credits on task completion, unlocks vouchers, and dispatches SMS/Email reminders', async () => {
    // 1. Check initial rewards overview
    const initialRewards = await api('/rewards/overview', {}, demoToken);
    expect(initialRewards.status).toBe(200);
    const startBalance = Number(initialRewards.json.creditsBalance);

    // 2. Create a high-priority task and complete it (+45 credits)
    const createdTask = await api(
      '/tasks',
      {
        method: 'POST',
        body: JSON.stringify({
          title: 'Ship hackathon rewards & SMS module',
          priority: 'high',
          status: 'pending',
        }),
      },
      demoToken,
    );
    expect(createdTask.status).toBe(201);
    const taskId = (createdTask.json.task as { id: string }).id;

    const completedTask = await api(
      `/tasks/${taskId}`,
      {
        method: 'PATCH',
        body: JSON.stringify({ status: 'completed' }),
      },
      demoToken,
    );
    expect(completedTask.status).toBe(200);
    expect(completedTask.json.creditsAwarded).toBe(45);
    expect(completedTask.json.newBalance).toBe(startBalance + 45);

    // Idempotency: re-toggling does not double-award credits
    await api(`/tasks/${taskId}`, { method: 'PATCH', body: JSON.stringify({ status: 'pending' }) }, demoToken);
    const secondComplete = await api(
      `/tasks/${taskId}`,
      { method: 'PATCH', body: JSON.stringify({ status: 'completed' }) },
      demoToken,
    );
    expect(secondComplete.json.creditsAwarded).toBe(0);

    // 3. Focus sprint completion bonus
    const focusRes = await api(
      '/rewards/focus-complete',
      {
        method: 'POST',
        body: JSON.stringify({ minutes: 25, taskTitle: 'Ship hackathon rewards & SMS module' }),
      },
      demoToken,
    );
    expect(focusRes.status).toBe(201);
    expect(focusRes.json.awarded).toBe(25);

    // 4. Redeem a voucher ("coffee-brew", costs 75 credits)
    const redeemRes = await api(
      '/rewards/redeem',
      {
        method: 'POST',
        body: JSON.stringify({ voucherId: 'coffee-brew' }),
      },
      demoToken,
    );
    expect(redeemRes.status).toBe(201);
    const voucher = redeemRes.json.voucher as { promo_code: string; title: string };
    expect(voucher.promo_code).toMatch(/^IAI-/);

    // 5. AI NLP reminder with SMS & Email channels + dispatch & audit log
    const smsPrompt = await api(
      '/ai/interact',
      {
        method: 'POST',
        body: JSON.stringify({
          conversationId,
          timezone: 'Asia/Kolkata',
          prompt: 'Remind me to present to hackathon judges tomorrow at 4:00 PM via SMS and email',
        }),
      },
      demoToken,
    );
    expect(smsPrompt.status).toBe(200);
    const aiRem = smsPrompt.json.response as {
      action: { name: string; arguments: { channels: string[] } };
    };
    expect(aiRem.action.name).toBe('create_reminder');
    expect(aiRem.action.arguments.channels).toContain('sms');
    expect(aiRem.action.arguments.channels).toContain('email');

    // Create a due reminder and verify check-due dispatches SMS & Email logs
    const pastIso = new Date(Date.now() - 60_000).toISOString();
    const dueRem = await api(
      '/reminders',
      {
        method: 'POST',
        body: JSON.stringify({
          title: 'Demo SMS & Email trigger',
          reminder_datetime: pastIso,
          channels: ['in_app', 'email', 'sms'],
          recipient_email: 'demo@interactai.local',
          recipient_phone: '+91 98765 43210',
        }),
      },
      demoToken,
    );
    expect(dueRem.status).toBe(201);

    const checkDue = await api('/reminders/check-due', { method: 'POST' }, demoToken);
    expect(checkDue.status).toBe(200);
    const dispatchedLogs = checkDue.json.dispatchedLogs as Array<{ channel: string }>;
    expect(dispatchedLogs.some((l) => l.channel === 'email')).toBe(true);
    expect(dispatchedLogs.some((l) => l.channel === 'sms')).toBe(true);

    const auditLogs = await api('/notifications/logs', {}, demoToken);
    expect(auditLogs.status).toBe(200);
    expect((auditLogs.json.logs as unknown[]).length).toBeGreaterThanOrEqual(2);
  });
});
