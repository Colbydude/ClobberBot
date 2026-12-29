import {
    Column,
    CreateDateColumn,
    Entity,
    JoinColumn,
    ManyToOne,
    OneToMany,
    PrimaryGeneratedColumn,
    UpdateDateColumn,
} from 'typeorm';

import { ArchipelagoSessionPlayer } from './archipelagoSessionPlayer';
import { ArchipelagoPlayer } from './archipelagoPlayer';

@Entity({ name: 'archipelago_sessions' })
export class ArchipelagoSession {
    @PrimaryGeneratedColumn('uuid')
    id: string;

    @Column()
    season: number;

    @Column()
    discord_guild_id: string;

    @ManyToOne(() => ArchipelagoPlayer)
    @JoinColumn({ name: 'started_by' })
    started_by: ArchipelagoPlayer;

    @Column()
    seed: string;

    @Column()
    server: string;

    @Column()
    host_slot: string;

    @Column()
    discord_channel_id: string;

    @Column()
    discord_join_message_id: string;

    @CreateDateColumn()
    created_at: Date;

    @UpdateDateColumn()
    updated_at: Date;

    @Column('datetime', { nullable: true })
    finished_at: Date | null;

    @OneToMany(() => ArchipelagoSessionPlayer, (player) => player.session)
    players: ArchipelagoSessionPlayer[];
}
