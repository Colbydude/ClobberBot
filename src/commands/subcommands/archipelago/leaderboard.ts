import { EmbedBuilder } from 'discord.js';
import { Table } from 'embed-table';
import { type CommandContext } from 'slash-create';

import { getPlayerLeaderboard } from '@/db/repositories/archipelagoPlayer';

/**
 * Display the Archipelago leaderboard in the command response.
 */
export async function leaderboard(ctx: CommandContext): Promise<void> {
    const entries = await getPlayerLeaderboard();
    const emojis = ['🥇', '🥈', '🥉', '4️⃣', '5️⃣', '6️⃣', '7️⃣', '8️⃣', '9️⃣', '🔟'];
    const table = new Table({
        titles: ['🏅', 'User', 'Points', '(C/R)'],
        titleIndexes: [0, 4, 36, 66],
        columnIndexes: [0, 4, 20, 36],
        start: '`',
        end: '`',
    });

    entries.forEach((entry) => {
        table.addRow([
            `${emojis.shift()}`,
            `${entry.discord_username}`,
            `${entry.score} Points`,
            `(${entry.total_completions}/${entry.total_releases})`,
        ]);
    });

    const field = table.toField();
    if (!field.value) field.value = 'No players yet.';

    const embed = new EmbedBuilder()
        .setTitle('Archipelago Leaderboard')
        .addFields(field)
        .setThumbnail('https://avatars.githubusercontent.com/u/76268402?s=200&v=4')
        .setColor(0x5865f2);
    await ctx.send({ embeds: [embed.toJSON()] });
}
