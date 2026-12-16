import {
    Column,
    CreateDateColumn,
    Entity,
    PrimaryGeneratedColumn,
    UpdateDateColumn,
} from 'typeorm';

@Entity({ name: 'archipelago_games' })
export class ArchipelagoGame {
    @PrimaryGeneratedColumn()
    id: number;

    @Column()
    archipelago_name: string;

    @Column()
    official_name: string;

    @Column()
    steamgrid_id: string;

    @Column('int', { nullable: true })
    boxart_override_id: number | null;

    @Column('int', { nullable: true })
    logo_override_id: number | null;

    @Column('int', { nullable: true })
    icon_override_id: number | null;

    @CreateDateColumn()
    created_at: Date;

    @UpdateDateColumn()
    updated_at: Date;
}
