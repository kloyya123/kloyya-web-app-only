import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { PGlite } from '@electric-sql/pglite';
import type { AppDb } from '@kloyya/db/client';
import { connections, syncRecords } from '@kloyya/db/schema';
import { createTestDb, createTestIdentity, startContextFor } from '../test/harness';
import type { StartContext } from '../tenant';
import { AiError, type AiProvider } from '../ai/provider';
import { ask } from './service';

let client: PGlite;
let db: AppDb;

beforeAll(async () => {
  ({ db, client } = await createTestDb());
});

afterAll(async () => {
  await client.close();
});

const structuredReply = (overrides: Record<string, unknown> = {}) =>
  JSON.stringify({
    decision: 'INVESTIGUER',
    confidence_score: 0.8,
    reasoning: ['The retrieved record supports this answer.'],
    evidence: [],
    risks: [],
    missing_information: [],
    recommended_action: 'I could not find a confirmed answer.',
    ...overrides,
  });

function fakeProvider(reply = structuredReply()): AiProvider & { lastSystem: string; lastUserMessage: string } {
  const state = { lastSystem: '', lastUserMessage: '' };
  return {
    name: 'openai',
    model: 'gpt-4o-mini',
    get lastSystem() {
      return state.lastSystem;
    },
    get lastUserMessage() {
      return state.lastUserMessage;
    },
    async complete(params) {
      state.lastSystem = params.system;
      state.lastUserMessage = params.messages[params.messages.length - 1]?.content ?? '';
      return { text: reply };
    },
  };
}

const brokenProvider: AiProvider = {
  name: 'openai',
  model: 'gpt-4o-mini',
  async complete() {
    throw new AiError('host down');
  },
};

async function workspaceWithRecord(email: string, payload: object): Promise<StartContext> {
  const identity = await createTestIdentity(db, { email, name: 'Asker' });
  const ctx = await startContextFor(db, identity);

  const [connection] = await db
    .insert(connections)
    .values({
      organizationId: ctx.organizationId,
      workspaceId: ctx.workspaceId,
      integrationId: 'gmail',
      status: 'connected',
    })
    .returning({ id: connections.id });

  await db.insert(syncRecords).values({
    organizationId: ctx.organizationId,
    workspaceId: ctx.workspaceId,
    connectionId: connection!.id,
    integrationId: 'gmail',
    resourceType: 'message',
    externalId: 'm-1',
    payload,
    contentHash: `hash-${email}`,
    fetchedAt: new Date(),
  });

  return ctx;
}

describe('ask', () => {
  it('passes connected workspace evidence to the model and returns structured citations', async () => {
    const ctx = await workspaceWithRecord('ask-hit@kloyya.test', {
      id: 'm-1',
      subject: 'Q3 board deck',
      snippet: 'The board deck is ready for review.',
    });
    const provider = fakeProvider(structuredReply({
      recommended_action: 'The Q3 board deck is ready for review.',
      evidence: [{ claim: 'Q3 board deck is ready', source: 'gmail', confidence: 0.9 }],
    }));

    const outcome = await ask(db, ctx, 'board deck', provider, undefined, undefined);

    expect(outcome.ok).toBe(true);
    if (!outcome.ok) return;
    expect(outcome.result.answer).toBe('The Q3 board deck is ready for review.');
    expect(outcome.result.decision).toBe('INVESTIGUER');
    expect(outcome.result.citations).toHaveLength(1);
    expect(outcome.result.citations[0]).toMatchObject({
      source: 'gmail',
      label: 'Q3 board deck is ready',
    });
    expect(provider.lastSystem).toContain('Q3 board deck');
    expect(provider.lastUserMessage).toBe('board deck');
  });

  it('returns no citations when the model provides no evidence', async () => {
    const ctx = await workspaceWithRecord('ask-no-citation@kloyya.test', {
      id: 'm-1',
      subject: 'Lunch plans',
    });
    const provider = fakeProvider(structuredReply({
      recommended_action: 'I could not find a confirmed revenue forecast.',
      evidence: [],
    }));

    const outcome = await ask(db, ctx, 'quarterly revenue forecast', provider, undefined, undefined);

    expect(outcome.ok).toBe(true);
    if (!outcome.ok) return;
    expect(outcome.result.citations).toHaveLength(0);
    expect(outcome.result.answer).toContain('could not find');
  });

  it('reports not_configured when no provider is available', async () => {
    const ctx = await workspaceWithRecord('ask-noai@kloyya.test', { id: 'm-1', subject: 'Anything' });
    const outcome = await ask(db, ctx, 'anything', null, undefined, undefined);
    expect(outcome).toMatchObject({ ok: false, reason: 'not_configured' });
  });

  it('reports ai_unavailable when the model host is down', async () => {
    const ctx = await workspaceWithRecord('ask-down@kloyya.test', { id: 'm-1', subject: 'Anything' });
    const outcome = await ask(db, ctx, 'anything', brokenProvider, undefined, undefined);
    expect(outcome).toMatchObject({ ok: false, reason: 'ai_unavailable' });
  });

  it('does not expose another workspace’s records in the model context', async () => {
    await workspaceWithRecord('ask-tenant-a@kloyya.test', {
      id: 'm-1',
      subject: 'Secret Alpha project',
    });
    const ctxB = await workspaceWithRecord('ask-tenant-b@kloyya.test', {
      id: 'm-2',
      subject: 'Unrelated Beta note',
    });
    const provider = fakeProvider();

    const outcome = await ask(db, ctxB, 'Alpha project', provider, undefined, undefined);

    expect(outcome.ok).toBe(true);
    expect(provider.lastSystem).not.toContain('Secret Alpha project');
    expect(provider.lastSystem).toContain('Unrelated Beta note');
  });
});
