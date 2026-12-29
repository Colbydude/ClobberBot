import { CommandContext, CommandOptionType, SlashCreator } from 'slash-create';

import ClobBotCommand from '@/clobbotcommand';

import { leaderboard } from './subcommands/archipelago/leaderboard';
import { openJoinModal, start } from './subcommands/archipelago/start';

export default class ArchipelagoStart extends ClobBotCommand {
    constructor(creator: SlashCreator) {
        super(creator, {
            name: 'archipelago',
            description: 'test',
            options: [
                {
                    type: CommandOptionType.SUB_COMMAND,
                    name: 'start',
                    description: 'Start an Archipelago session.',
                    options: [
                        {
                            name: 'server',
                            type: CommandOptionType.STRING,
                            description: 'The Archipelago server to connect to.',
                            required: true,
                        },
                        {
                            name: 'slot',
                            type: CommandOptionType.STRING,
                            description:
                                'The slot to join as. This prevents the user who starts the session from needing to also join.',
                            required: true,
                        },
                    ],
                },
                {
                    type: CommandOptionType.SUB_COMMAND,
                    name: 'leaderboard',
                    description: 'Display the Archipelago Leaderboard',
                },
            ],
        });

        this.filePath = __filename;
        creator.registerGlobalComponent('open_slot_modal', (ctx) =>
            openJoinModal(ctx, this.client),
        );
    }

    async run(ctx: CommandContext): Promise<void> {
        try {
            await ctx.defer();

            const guild = await this.getGuild(ctx);
            const member = await this.getMember(guild, ctx.user.id);

            switch (ctx.subcommands[0]) {
                case 'start':
                    await start(ctx, guild, member);
                    break;
                case 'leaderboard':
                    await leaderboard(ctx);
                    break;
            }
        } catch (error) {
            await this.handleError(ctx, error as Error);
        }
    }
}
