import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, UpdateDateColumn } from 'typeorm';

@Entity('users')
export class User {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ unique: true })
  email: string;

  @Column()
  password?: string; // Opt-out password in select queries if needed, but for simplicity keeping it as a column

  @Column()
  name: string;

  @Column({ default: 'CUSTOMER' })
  role: string; // 'CUSTOMER' | 'ADMIN'

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
