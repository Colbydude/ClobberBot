import { type Client } from 'archipelago.js';
import {
    type Client as DiscordClient,
    type Guild,
    type GuildMember,
    type TextChannel,
    ActionRowBuilder,
    TextInputBuilder,
    TextInputStyle,
} from 'discord.js';
import {
    type CommandContext,
    type ComponentContext,
    ComponentType,
    TextInputStyle as SlashTextInputStyle,
} from 'slash-create';

import {
    connect,
    createJoinEmbed,
    disconnectClient,
    findJoinSession,
    findPlayerBySlotName,
    listenerQueue,
    registerJoinMessage,
    setJoinButtonDisabled,
} from '@/archipelagoClient';
import { type ArchipelagoPlayer } from '@/db/models/archipelagoPlayer';
import { type ArchipelagoPlayerGame } from '@/db/models/archipelagoPlayerGame';
import { type ArchipelagoSession } from '@/db/models/archipelagoSession';
import { findOrCreatePlayer } from '@/db/repositories/archipelagoPlayer';
import { findOrCreateGameForPlayer } from '@/db/repositories/archipelagoPlayerGame';
import { createSession } from '@/db/repositories/archipelagoSession';
import { addSessionPlayer } from '@/db/repositories/archipelagoSessionPlayer';
import logger from '@/logger';

/**
 * Connect to an Archipelago server and create its session and join message.
 */
export async function start(ctx: CommandContext, guild: Guild, member: GuildMember): Promise<void> {
    const channel = ctx.channelID;
    const server = ctx.options.start.server;
    const slot = ctx.options.start.slot;
    let client: Client;

    // Connect to the Archipelago Server.
    try {
        client = await connect(guild.id, channel, server, slot);
    } catch (error) {
        logger.error(error);
        await ctx.sendFollowUp({ content: `💥 | ${String(error)}`, ephemeral: true });

        return;
    }

    let player: ArchipelagoPlayer;
    let session: ArchipelagoSession;
    let game: ArchipelagoPlayerGame;

    // No solo games allowed. :)
    if (Object.values(client.players.slots).length == 1) {
        await disconnectClient(guild.id, client);
        await ctx.sendFollowUp({
            content: `🔪 | No solo Archipelagos allowed. :)`,
            ephemeral: true,
        });

        return;
    }

    // Create the session.
    try {
        player = await findOrCreatePlayer({
            discord_id: member.user.id,
            discord_username: member.user.username,
        });
        session = await createSession({
            discord_guild_id: guild.id,
            seed: client.room.seedName,
            started_by: player,
            server,
            host_slot: slot,
            discord_channel_id: channel,
        });
        game = await findOrCreateGameForPlayer({ player, name: client.players.self.game });

        await addSessionPlayer({ session, player, game, slot });
        await ctx.send({
            content: `🎮 | ${member.user.username} started a session and joined under slot ${slot}, playing ${client.players.self.game}!`,
        });
    } catch (error) {
        await disconnectClient(guild.id, client);
        logger.error(error);
        await ctx.sendFollowUp({ content: `💥 | ${String(error)}`, ephemeral: true });

        return;
    }

    // Display embed with join button.
    try {
        const discordChannel = (await guild.channels.fetch(channel)) as TextChannel | null;

        if (!discordChannel) throw new Error(`Could not fetch channel for ${channel}.`);

        const joinMessage = await createJoinEmbed(discordChannel, session);

        try {
            registerJoinMessage(guild.id, client, joinMessage.id, session);
        } catch (error) {
            try {
                await setJoinButtonDisabled(joinMessage, true);
            } catch (disableError) {
                logger.error('Could not disable the Archipelago Join button.', disableError);
            }

            throw error;
        }
    } catch (error) {
        await disconnectClient(guild.id, client);

        throw error;
    }
}

/**
 * Open the slot form and register the player.
 */
export async function openJoinModal(
    buttonCtx: ComponentContext,
    discordClient: DiscordClient,
): Promise<void> {
    const entry = findJoinSession(buttonCtx.guildID, buttonCtx.message.id);

    if (!entry?.join) {
        await buttonCtx.send({
            content: 'This Archipelago session has ended or is temporarily unavailable.',
            ephemeral: true,
        });

        return;
    }

    const { session } = entry.join;
    const row = new ActionRowBuilder<TextInputBuilder>().addComponents(
        new TextInputBuilder()
            .setCustomId('slot_name')
            .setLabel('Your Archipelago Slot Name')
            .setStyle(TextInputStyle.Short)
            .setRequired(true),
    );
    const component = row.toJSON();

    await buttonCtx.sendModal(
        {
            title: 'Join Archipelago',
            components: [
                {
                    ...component,
                    type: ComponentType.ACTION_ROW,
                    components: component.components.map((input) => ({
                        ...input,
                        type: ComponentType.TEXT_INPUT,
                        style: SlashTextInputStyle.SHORT,
                    })),
                },
            ],
        },
        async (modalCtx) => {
            await modalCtx.defer(true);

            listenerQueue.enqueue(async () => {
                try {
                    if (findJoinSession(buttonCtx.guildID, buttonCtx.message.id) !== entry) {
                        throw new Error(
                            'This Archipelago session has ended or is temporarily unavailable.',
                        );
                    }

                    if (!modalCtx.guildID) throw new Error('Guild ID not set.');

                    const guild = await discordClient.guilds.fetch(modalCtx.guildID);
                    const member = await guild.members.fetch(modalCtx.user.id);
                    const slot = modalCtx.values['slot_name'];

                    if (typeof slot !== 'string' || !slot) {
                        throw new Error('An Archipelago slot name is required.');
                    }

                    logger.info(`${member.user.username} joining under slot ${slot}...`);

                    const slotData = findPlayerBySlotName(entry.client, slot);
                    const player = await findOrCreatePlayer({
                        discord_id: member.user.id,
                        discord_username: member.user.username,
                    });
                    const game = await findOrCreateGameForPlayer({ player, name: slotData.game });

                    await addSessionPlayer({ session, player, game, slot });
                    await modalCtx.send(
                        `🎮 | ${member.user.username} joined under slot ${slot}, playing ${slotData.game}!`,
                    );
                } catch (error) {
                    logger.error(error);
                    await modalCtx.send({ content: `💥 | ${String(error)}`, ephemeral: true });
                    return;
                }
            });
        },
    );
}
