import { IsNull, Not } from 'typeorm';

import { DB, logger } from '@/db';
import { ArchipelagoSession } from '@/db/models/archipelagoSession';

const repo = DB.getRepository(ArchipelagoSession);

/**
 * Creates the Archipielago session.
 * @throws If there is an existing session for the given seed.
 */
export async function createSession(
    sessionData: Pick<
        ArchipelagoSession,
        'discord_guild_id' | 'seed' | 'started_by' | 'server' | 'host_slot' | 'discord_channel_id'
    >,
): Promise<ArchipelagoSession> {
    logger.info('Registering Archipelago Session...');

    const existing = await repo.findOne({
        where: { discord_guild_id: sessionData.discord_guild_id, seed: sessionData.seed },
    });

    if (existing) throw 'Session already created for this seed!';

    const session = repo.create(sessionData);
    await repo.save(session);

    return session;
}

/**
 * Save the ID of the message created after using /archipelago start.
 * @throws If the session has already finished.
 */
export async function saveJoinMessage(
    session: ArchipelagoSession,
    messageId: string,
): Promise<void> {
    const result = await repo.update(
        { id: session.id, finished_at: IsNull() },
        { discord_join_message_id: messageId },
    );

    if (result.affected !== 1) throw new Error('Session is no longer active!');

    session.discord_join_message_id = messageId;
}

/**
 * Get in progress sessions that have session meta.
 */
export async function findRecoverableSessions(): Promise<ArchipelagoSession[]> {
    return repo.find({
        where: {
            finished_at: IsNull(),
            server: Not(IsNull()),
            host_slot: Not(IsNull()),
            discord_channel_id: Not(IsNull()),
        },
        relations: { started_by: true },
    });
}

/**
 * Finds the Archipelago session by the given seed/Discord Guild.
 * @throws If a session cannot be found.
 */
export async function findSessionBySeed(
    sessionData: Pick<ArchipelagoSession, 'discord_guild_id' | 'seed'>,
): Promise<ArchipelagoSession> {
    const session = await repo.findOne({
        where: { discord_guild_id: sessionData.discord_guild_id, seed: sessionData.seed },
    });

    if (!session)
        throw `Session could not be found for Guild ${sessionData.discord_guild_id} with Seed ${sessionData.seed}.`;

    return session;
}
