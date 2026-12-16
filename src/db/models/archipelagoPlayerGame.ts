import {
    Column,
    CreateDateColumn,
    Entity,
    JoinColumn,
    ManyToOne,
    PrimaryGeneratedColumn,
    UpdateDateColumn,
} from 'typeorm';

import { ArchipelagoGame } from './archipelagoGame';
import { ArchipelagoPlayer } from './archipelagoPlayer';

@Entity({ name: 'archipelago_player_games' })
export class ArchipelagoPlayerGame {
    @PrimaryGeneratedColumn()
    id: number;

    @Column()
    season: number;

    @ManyToOne((_) => ArchipelagoPlayer)
    @JoinColumn({ name: 'player_id' })
    player: ArchipelagoPlayer;

    @ManyToOne((_) => ArchipelagoGame)
    @JoinColumn({ name: 'game_id' })
    game: ArchipelagoGame;

    @Column()
    name: string;

    @Column()
    completions: number;

    @Column()
    releases: number;

    @CreateDateColumn()
    created_at: Date;

    @UpdateDateColumn()
    updated_at: Date;
}
