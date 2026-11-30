import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { PGlite } from '@electric-sql/pglite';
import { connections } from '@kloyya/db/schema';
import { withTenantScope } from '@kloyya/db/scope';
import { createTestDb, createTestIdentity, startContextFor } from '../test/harness';
import type { StartContext } from '../tenant';
import { createTokenCrypto } from '../crypto/tokens';
import { syncGoogleCalendar } from './sync';
import { getStaticAccessToken, getValidAccessToken } from './tokens';

describe('paused integrations', () => {
  let db: Awaited<ReturnType<typeof createTestDb>>['db'];
  let client: PGlite;
  let ctx: StartContext;
  const crypto = createTokenCrypto(Buffer.alloc(32, 7).toString('base64'));

  beforeEach(async () => {
    ({ db, client } = await createTestDb());
    const identity = await createTestIdentity(db, { email: 'paused-connector@kloyya.test' });
    ctx = await startContextFor(db, identity);
  });

  afterEach(async () => {
    await client.close();
  });

  async function insertPausedConnection(integrationId: string): Promise<void> {
    await withTenantScope(db, ctx.organizationId, async (tx) => {
      await tx.insert(connections).values({
        organizationId: ctx.organizationId,
        workspaceId: ctx.workspaceId,
        integrationId,
        status: 'paused',
        connectedByUserId: ctx.userId,
        accessTokenEnc: crypto.encrypt('access-token'),
        refreshTokenEnc: crypto.encrypt('refresh-token'),
        accessTokenExpiresAt: new Date(0),
      });
    });
  }

  it('does not decrypt or refresh a paused OAuth connection', async () => {
    await insertPausedConnection('google_calendar');

    let refreshCalled = false;
    const result = await getValidAccessToken(db, crypto, ctx, 'google_calendar', {
      clientId: 'client',
      clientSecret: 'secret',
      refresh: async () => {
        refreshCalled = true;
        throw new Error('refresh must not run for paused connections');
      },
    });

    expect(result).toEqual({ ok: false, reason: 'paused' });
    expect(refreshCalled).toBe(false);
  });

  it('does not return a static provider token while the connection is paused', async () => {
    await insertPausedConnection('notion');

    const result = await getStaticAccessToken(db, crypto, ctx, 'notion');

    expect(result).toEqual({ ok: false, reason: 'paused' });
  });

  it('does not make provider requests when a paused connection is synced directly', async () => {
    await insertPausedConnection('google_calendar');

    const result = await syncGoogleCalendar(db, crypto, ctx, {
      clientId: 'client',
      clientSecret: 'secret',
      fetchImpl: async () => {
        throw new Error('provider fetch must not run for paused connections');
      },
    });

    expect(result).toMatchObject({ ok: false, reason: 'paused', fetched: 0, written: 0 });
  });
});
