import { Events, GatewayDispatchEvents } from 'discord.js';
import path from 'path';
import { GatewayServer, SlashCreator } from 'slash-create';

import { restoreSessions } from './archipelagoClient';
import bot from './bot';
import { initDB } from './db';
import logger from './logger';

(async () => {
    // Register commands.
    const creator = new SlashCreator({
        client: bot,

        applicationID: process.env.DISCORD_CLIENT_ID,
        publicKey: process.env.DISCORD_CLIENT_PUBKEY,
        token: process.env.DISCORD_CLIENT_TOKEN,
    }).withServer(
        new GatewayServer((handler) => bot.ws.on(GatewayDispatchEvents.InteractionCreate, handler)),
    );

    const commandsDir = path.join(__dirname, './commands');

    await creator.registerCommandsIn(
        commandsDir,
        (file) => path.dirname(file) === commandsDir && path.extname(file) == '.js',
    );
    await creator.syncCommands();
    await creator.syncCommandsIn('425423795264815104', true);

    logger.info(`Loaded ${creator.commands.size} command handlers.`);

    // Initialize database.
    await initDB();

    // Attempt to restore any sessions (in the case that the bot stopped or restarted).
    bot.once(Events.ClientReady, () => {
        let restoring = false;

        const recover = async () => {
            if (restoring) return;

            restoring = true;

            try {
                await restoreSessions();
            } catch (error) {
                logger.error(`Could not load Archipelago sessions for recovery: ${String(error)}`);
            } finally {
                restoring = false;
            }
        };

        void recover();

        setInterval(() => void recover(), 60000);
    });

    // Connect the bot.
    await bot.login(process.env.DISCORD_CLIENT_TOKEN);
})().catch((error: unknown) => {
    logger.error(`Bot startup failed: ${String(error)}`);
    process.exitCode = 1;
});
