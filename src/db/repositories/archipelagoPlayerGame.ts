import { DB, logger } from '..';
import { ArchipelagoGame } from '../models/archipelagoGame';
import { ArchipelagoPlayerGame } from '../models/archipelagoPlayerGame';

const repo = DB.getRepository(ArchipelagoPlayerGame);
const gameRepo = DB.getRepository(ArchipelagoGame);

/**
 * Finds or creates the given game for the given player.
 */
export async function findOrCreateGameForPlayer(
    gameData: Pick<ArchipelagoPlayerGame, 'player' | 'name'>,
): Promise<ArchipelagoPlayerGame> {
    let game = await repo.findOne({
        where: {
            name: gameData.name,
            player: { id: gameData.player.id },
        },
        relations: { player: true },
    });

    if (!game) {
        logger.info(
            `Registering new game ${gameData.name} for player ${gameData.player.discord_username}.`,
        );
        let archipelagoGame = await gameRepo.findOne({
            where: { archipelago_name: gameData.name },
        });
        if (!archipelagoGame) {
            archipelagoGame = await gameRepo.save(
                gameRepo.create({ archipelago_name: gameData.name }),
            );
        }

        game = repo.create({
            ...gameData,
            game: archipelagoGame,
            completions: 0,
            releases: 0,
        });
        await repo.save(game);
    }

    return game;
}
