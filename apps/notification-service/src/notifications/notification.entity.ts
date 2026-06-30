import { Entity, PrimaryColumn, Column, CreateDateColumn } from 'typeorm';

@Entity('notifications')
export class NotificationRecord {
  @PrimaryColumn()
  id: string;

  @Column()
  recipient: string;

  @Column()
  channel: string; // 'email' | 'sms'

  @Column({ nullable: true })
  subject?: string;

  @Column({ type: 'text' })
  body: string;

  @Column({ default: 'pending' })
  status: string; // 'sent' | 'pending' | 'failed'

  @CreateDateColumn()
  createdAt: Date;
}
