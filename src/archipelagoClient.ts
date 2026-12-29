import { Client, NetworkSlot } from 'archipelago.js';
import {
    ActionRowBuilder,
    ButtonBuilder,
    ButtonStyle,
    DiscordAPIError,
    EmbedBuilder,
    Message,
    TextChannel,
} from 'discord.js';

import { bot } from './bot';
import { type ArchipelagoSession } from './db/models/archipelagoSession';
import {
    findRecoverableSessions,
    findSessionBySeed,
    saveJoinMessage,
} from './db/repositories/archipelagoSession';
import { findOrCreateGameForPlayer } from './db/repositories/archipelagoPlayerGame';
import {
    addSessionPlayer,
    findSessionPlayersBySlot,
    finishPlayers,
} from './db/repositories/archipelagoSessionPlayer';
import { createScopedLogger } from './logger';
import Queue from './queue';

const logger = createScopedLogger('Archipelago');

interface ActiveClient {
    guild: string;
    channel: string;
    client: Client;
    join?: { messageId: string; session: ArchipelagoSession };
}

export const activeClients: ActiveClient[] = [];
export const listenerQueue = new Queue<void>();
const connectingSessions = new Set<string>();

/**
 * Connect the bot to the Archipelago server.
 * @throws If login fails, the connection is lost, the seed does not match, or the session is already active or connecting.
 */
export async function connect(
    guildId: string,
    channelId: string,
    server: string,
    hostSlot: string,
    expectedSeed?: string,
): Promise<Client> {
    const key = expectedSeed === undefined ? undefined : JSON.stringify([guildId, expectedSeed]);

    if (key && connectingSessions.has(key)) {
        throw new Error('This Archipelago session is already connecting.');
    }

    if (key) connectingSessions.add(key);

    const client = new Client();

    client.socket.on('disconnected', async () => {
        if (!activeClients.some((entry) => entry.guild === guildId && entry.client === client))
            return;

        logger.warn('Disconnected from the Archipelago Server.');

        await removeClient(guildId, client, false);

        try {
            const guild = await bot.guilds.fetch(guildId);
            const channel = (await guild.channels.fetch(channelId)) as TextChannel;

            await channel.send(`💥 | ClobberBot Archipelago client disconnected; reconnecting.`);
        } catch (error) {
            logger.error(error);
        }
    });

    client.messages.on('goaled', async (_, player) => {
        if (expectedSeed !== undefined && client.room.seedName !== expectedSeed) return;

        listenerQueue.enqueue(async () => {
            logger.info(`Goal detected for ${player.alias}.`);

            try {
                const guild = await bot.guilds.fetch(guildId);
                const channel = (await guild.channels.fetch(channelId)) as TextChannel;

                const session = await findSessionBySeed({
                    discord_guild_id: guildId,
                    seed: client.room.seedName,
                });
                const players = (await findSessionPlayersBySlot(session.id, player.alias)).filter(
                    (p) => p.finished_at == null,
                );

                // Send message(s) to Discord.
                await Promise.all(
                    players.map((player) =>
                        channel.send(`🎉 | ${player.slot} has finished ${player.game.name}!`),
                    ),
                );

                // Log in DB.
                const allFinished = await finishPlayers(session.id, players, 'finished');

                // Send message if everyone finished.
                if (allFinished) {
                    logger.info(`All ${players.length} players for ${session.id} have finished.`);
                    await removeClient(guild.id, client, true);
                    client.socket.disconnect();
                    await channel.send(`🏁 | Archipelago finished!`);
                }
            } catch (error) {
                logger.error(error);
            }
        });
    });

    client.messages.on('released', async (_, player) => {
        if (expectedSeed !== undefined && client.room.seedName !== expectedSeed) return;

        listenerQueue.enqueue(async () => {
            logger.info(`Release detected for ${player.alias}.`);

            try {
                const guild = await bot.guilds.fetch(guildId);
                const channel = (await guild.channels.fetch(channelId)) as TextChannel;

                const session = await findSessionBySeed({
                    discord_guild_id: guildId,
                    seed: client.room.seedName,
                });
                const players = (await findSessionPlayersBySlot(session.id, player.alias)).filter(
                    (p) => p.finished_at == null,
                );

                // Send message(s) to Discord.
                await Promise.all(
                    players.map((player) =>
                        channel.send(`💢 | ${player.slot} has released ${player.game.name}.`),
                    ),
                );

                // Log in DB.
                const allFinished = await finishPlayers(session.id, players, 'released');

                // Send message if everyone finished.
                if (allFinished) {
                    logger.info(`All ${players.length} players for ${session.id} have finished.`);
                    await removeClient(guild.id, client, true);
                    client.socket.disconnect();
                    await channel.send(`🏁 | Archipelago finished!`);
                }
            } catch (error) {
                logger.error(error);
            }
        });
    });

    try {
        logger.info(`Connecting to server at ${server} under slot ${hostSlot}...`);
        await client.login(server, hostSlot);

        if (expectedSeed !== undefined && client.room.seedName !== expectedSeed) {
            throw new Error(`Server seed does not match session ${expectedSeed}.`);
        }

        if (!client.socket.connected)
            throw new Error('Archipelago connection was lost during login.');

        if (
            activeClients.some(
                (entry) =>
                    entry.guild === guildId && entry.client.room.seedName === client.room.seedName,
            )
        ) {
            throw new Error('This Archipelago session is already active in this server.');
        }

        activeClients.push({ guild: guildId, channel: channelId, client });
        logger.info('Connected.');

        return client;
    } catch (error) {
        client.socket.disconnect();
        logger.error(`Error connecting to server. ${String(error)}`);
        throw error;
    } finally {
        if (key) connectingSessions.delete(key);
    }
}

/**
 * Send a session join embed and save its message ID.
 * @throws If sending the message or saving its ID fails.
 */
export async function createJoinEmbed(channel: TextChannel, session: ArchipelagoSession) {
    const message = await channel.send({
        embeds: [
            new EmbedBuilder()
                .setTitle('Archipelago Session Created')
                .setDescription(
                    `Seed: \`${session.seed}\`\nJoin to get ~~Archipelapoints~~ _Bing Bong Points_:tm:.`,
                )
                .setThumbnail('https://avatars.githubusercontent.com/u/76268402?s=200&v=4')
                .setColor(0x5865f2),
        ],
        components: [
            new ActionRowBuilder<ButtonBuilder>().addComponents(
                new ButtonBuilder()
                    .setStyle(ButtonStyle.Primary)
                    .setLabel('Join')
                    .setCustomId('open_slot_modal'),
            ),
        ],
    });

    try {
        await saveJoinMessage(session, message.id);
    } catch (error) {
        try {
            await setJoinButtonDisabled(message, true);
        } catch (disableError) {
            logger.error('Could not disable the Archipelago Join button.', disableError);
        }

        throw error;
    }

    return message;
}

/**
 * Remove an active client and disconnect it.
 */
export async function disconnectClient(guildId: string, client: Client): Promise<void> {
    await removeClient(guildId, client, false);
    client.socket.disconnect();
}

/**
 * Find the active client associated with a guild and join message.
 */
export function findJoinSession(guildId: string | undefined, messageId: string) {
    return activeClients.find(
        (entry) => entry.guild === guildId && entry.join?.messageId === messageId,
    );
}

/**
 * Find the given player by their slot name.
 * @throws If the slot cannot be found.
 */
export function findPlayerBySlotName(client: Client, alias: string): NetworkSlot {
    const slots = client.players.slots;

    for (const slot of Object.values(slots)) {
        if (slot.name === alias) return slot;
    }

    throw `Could not find the slot ${alias}!`;
}

/**
 * Associate a join message and session with an active client.
 * @throws If the client is no longer active in the guild.
 */
export function registerJoinMessage(
    guildId: string,
    client: Client,
    messageId: string,
    session: ArchipelagoSession,
): void {
    const entry = activeClients.find((item) => item.guild === guildId && item.client === client);

    if (!entry) throw new Error('The Archipelago connection is no longer active.');

    entry.join = { messageId, session };
}

/**
 * Remove client from the list of active clients.
 */
async function removeClient(
    guildId: string,
    client: Client,
    disableButton: boolean,
): Promise<void> {
    const index = activeClients.findIndex(
        (entry) => entry.guild === guildId && entry.client === client,
    );

    if (index !== -1) {
        const [entry] = activeClients.splice(index, 1);

        if (!entry.join || !disableButton) return;

        try {
            const guild = await bot.guilds.fetch(entry.guild);
            const channel = (await guild.channels.fetch(entry.channel)) as TextChannel;
            const message = await channel.messages.fetch(entry.join.messageId);

            await setJoinButtonDisabled(message, true);
        } catch (error) {
            logger.error('Could not disable the Archipelago Join button.', error);
        }
    }
}

/**
 * Restore recoverable sessions.
 * @throws If recoverable sessions can't be retrieved.
 */
export async function restoreSessions(): Promise<void> {
    const sessions = await findRecoverableSessions();

    for (const session of sessions) {
        const { discord_guild_id: guildId, discord_channel_id, server, host_slot } = session;

        if (!discord_channel_id || !server || !host_slot) {
            logger.warn(`Session ${session.id} is missing recovery details.`);
            continue;
        }

        const key = JSON.stringify([guildId, session.seed]);

        if (
            activeClients.some(
                (entry) => entry.guild === guildId && entry.client.room.seedName === session.seed,
            ) ||
            connectingSessions.has(key)
        ) {
            continue;
        }

        let client: Client | undefined;

        try {
            client = await connect(guildId, discord_channel_id, server, host_slot, session.seed);

            if (!session.started_by) throw new Error('The session host could not be found.');

            const hostEntries = await findSessionPlayersBySlot(session.id, host_slot);

            if (!hostEntries.some((entry) => entry.player.id === session.started_by.id)) {
                const game = await findOrCreateGameForPlayer({
                    player: session.started_by,
                    name: client.players.self.game,
                });
                await addSessionPlayer({
                    session,
                    player: session.started_by,
                    game,
                    slot: host_slot,
                });
            }

            const guild = await bot.guilds.fetch(guildId);
            const channel = (await guild.channels.fetch(discord_channel_id)) as TextChannel;
            let message: Message;

            if (session.discord_join_message_id) {
                try {
                    message = await channel.messages.fetch(session.discord_join_message_id);
                } catch (error) {
                    if (!(error instanceof DiscordAPIError) || error.code !== 10008) throw error;

                    message = await createJoinEmbed(channel, session);
                }
            } else {
                message = await createJoinEmbed(channel, session);
            }

            await setJoinButtonDisabled(message, false);
            registerJoinMessage(guildId, client, message.id, session);
            logger.info(`Restored Archipelago session ${session.id}.`);
        } catch (error) {
            logger.error(`Could not restore Archipelago session ${session.id}: ${String(error)}`);

            if (client) {
                await disconnectClient(guildId, client);
            }
        }
    }
}

/**
 * Enable or disable the join button on a session message.
 * @throws If editing the message fails.
 */
export async function setJoinButtonDisabled(message: Message, disabled: boolean): Promise<void> {
    await message.edit({
        components: [
            new ActionRowBuilder<ButtonBuilder>().addComponents(
                new ButtonBuilder()
                    .setCustomId('open_slot_modal')
                    .setLabel('Join')
                    .setStyle(ButtonStyle.Primary)
                    .setDisabled(disabled),
            ),
        ],
    });
}
