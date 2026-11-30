import { eq, and } from 'drizzle-orm';
import { db } from '@kloyya/db';
import { graphNodes, graphEdges } from '@kloyya/db/schema';
import type { graphNodeTypeEnum, graphEdgeTypeEnum } from '@kloyya/db/schema';
import type { UnifiedEvent, UnifiedEventType } from '@kloyya/core';

type GraphNodeType = (typeof graphNodeTypeEnum.enumValues)[number];
type GraphEdgeType = (typeof graphEdgeTypeEnum.enumValues)[number];

function toGraphNodeType(type: UnifiedEventType): GraphNodeType {
  switch (type) {
    case 'document':
    case 'meeting':
    case 'task':
    case 'decision':
      return type;
    case 'message':
    case 'mention':
    case 'reaction':
    case 'status_change':
      return 'conversation';
    case 'relationship':
      return 'person';
    case 'attachment':
      return 'document';
    case 'integration_event':
      return 'tool';
  }
}

/**
 * Graph Builder — Transforms a UnifiedEvent into Graph Nodes and Edges.
 * 
 * Principles:
 * 1. Idempotent: Running the same event twice updates, doesn't duplicate.
 * 2. Tenant-scoped: All queries are strictly bound to organizationId and workspaceId.
 * 3. Relational: Automatically creates edges between the actor, the content, and references.
 */

export async function ingestEventToGraph(event: UnifiedEvent): Promise<void> {
  // 1. Upsert the Actor (Person)
  const actorNodeId = await upsertNode({
    organizationId: event.organizationId,
    workspaceId: event.workspaceId,
    externalId: event.actor.externalId || event.actor.id,
    externalProvider: event.provider,
    type: 'person',
    name: event.actor.name,
    content: event.actor.role ? `Role: ${event.actor.role}` : undefined,
    metadata: event.actor.metadata || {},
  });

  // 2. Upsert the Main Event Node (Message, Document, Task, etc.)
  const eventNodeId = await upsertNode({
    organizationId: event.organizationId,
    workspaceId: event.workspaceId,
    externalId: event.externalId,
    externalProvider: event.provider,
    type: toGraphNodeType(event.type),
    name: event.context.channelName || event.context.projectName || `${event.type} ${event.externalId}`,
    content: event.content.text,
    metadata: {
      ...event.metadata,
      status: event.status,
      priority: event.priority,
      dueAt: event.dueAt,
      tags: event.tags,
    },
  });

  // 3. Create Edge: Actor -> AUTHORED -> Event
  await upsertEdge({
    organizationId: event.organizationId,
    workspaceId: event.workspaceId,
    sourceId: actorNodeId,
    targetId: eventNodeId,
    type: 'AUTHORED',
    metadata: { role: 'author', timestamp: event.timestamp },
    sourceProvider: event.provider,
    sourceEventId: event.externalId,
  });

  // 4. Upsert References and create Edges
  for (const ref of event.references) {
    const refNodeId = await upsertNode({
      organizationId: event.organizationId,
      workspaceId: event.workspaceId,
      externalId: ref.externalId || ref.name,
      externalProvider: ref.type === 'url' ? 'web' : event.provider,
      type: ref.type === 'url' ? 'document' : ref.type === 'other' ? 'knowledge' : ref.type,
      name: ref.name,
      content: ref.context,
      metadata: { url: ref.url, ...(ref.metadata || {}) },
    });

    await upsertEdge({
      organizationId: event.organizationId,
      workspaceId: event.workspaceId,
      sourceId: eventNodeId,
      targetId: refNodeId,
      type: 'REFERENCES',
      metadata: { context: ref.context },
      sourceProvider: event.provider,
      sourceEventId: event.externalId,
    });
  }

  // 5. Create Edges for other Participants
  for (const participant of event.participants) {
    if (participant.actor.id === event.actor.id) continue;

    const participantNodeId = await upsertNode({
      organizationId: event.organizationId,
      workspaceId: event.workspaceId,
      externalId: participant.actor.externalId || participant.actor.id,
      externalProvider: event.provider,
      type: 'person',
      name: participant.actor.name,
      metadata: participant.actor.metadata || {},
    });

    const edgeType: GraphEdgeType = participant.role === 'mention' ? 'MENTIONS' : 'PARTICIPATES_IN';
    
    await upsertEdge({
      organizationId: event.organizationId,
      workspaceId: event.workspaceId,
      sourceId: participantNodeId,
      targetId: eventNodeId,
      type: edgeType,
      metadata: { role: participant.role, participatedAt: participant.participatedAt },
      sourceProvider: event.provider,
      sourceEventId: event.externalId,
    });
  }
}

/**
 * Helper: Upsert a Graph Node (Insert or Update based on externalId + provider)
 * Returns the internal UUID of the node.
 */
async function upsertNode(input: {
  organizationId: string;
  workspaceId: string;
  externalId: string;
  externalProvider: string;
  type: GraphNodeType;
  name: string;
  content?: string | undefined;
  metadata: Record<string, unknown>;
}): Promise<string> {
  const [existing] = await db
    .select({ id: graphNodes.id })
    .from(graphNodes)
    .where(
      and(
        eq(graphNodes.organizationId, input.organizationId),
        eq(graphNodes.workspaceId, input.workspaceId),
        eq(graphNodes.externalProvider, input.externalProvider),
        eq(graphNodes.externalId, input.externalId)
      )
    )
    .limit(1);

  if (existing) {
    await db
      .update(graphNodes)
      .set({
        name: input.name,
        content: input.content !== undefined ? input.content : graphNodes.content,
        metadata: input.metadata,
        updatedAt: new Date(),
        lastSeenAt: new Date(),
      })
      .where(eq(graphNodes.id, existing.id));
    
    return existing.id;
  }

  const [newNode] = await db
    .insert(graphNodes)
    .values({
      organizationId: input.organizationId,
      workspaceId: input.workspaceId,
      externalId: input.externalId,
      externalProvider: input.externalProvider,
      type: input.type,
      name: input.name,
      content: input.content,
      metadata: input.metadata,
      lastSeenAt: new Date(),
    })
    .returning({ id: graphNodes.id });

  // ✅ CORRECTION : Vérification explicite pour satisfaire TypeScript strict
  if (!newNode) {
    throw new Error('Failed to insert graph node');
  }

  return newNode.id;
}

/**
 * Helper: Upsert a Graph Edge
 */
async function upsertEdge(input: {
  organizationId: string;
  workspaceId: string;
  sourceId: string;
  targetId: string;
  type: GraphEdgeType;
  metadata: Record<string, unknown>;
  sourceProvider?: string;
  sourceEventId?: string;
}): Promise<void> {
  await db
    .insert(graphEdges)
    .values({
      organizationId: input.organizationId,
      workspaceId: input.workspaceId,
      sourceId: input.sourceId,
      targetId: input.targetId,
      type: input.type,
      metadata: input.metadata,
      sourceProvider: input.sourceProvider,
      sourceEventId: input.sourceEventId,
      occurredAt: new Date(),
    })
    .onConflictDoUpdate({
      target: [graphEdges.workspaceId, graphEdges.sourceId, graphEdges.targetId, graphEdges.type],
      set: {
        metadata: input.metadata,
        updatedAt: new Date(),
        occurredAt: new Date(),
      },
    });
}
