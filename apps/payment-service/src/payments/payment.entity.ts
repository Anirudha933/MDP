import { Entity, PrimaryColumn, Column, CreateDateColumn } from 'typeorm';

@Entity('payments')
export class PaymentRecord {
  @PrimaryColumn()
  paymentId: string;

  @Column()
  orderId: string;

  @Column({ type: 'decimal', precision: 10, scale: 2 })
  amount: number;

  @Column({ default: 'USD' })
  currency: string;

  @Column()
  status: string;

  @Column()
  transactionId: string;

  @Column({ default: 'stripe' })
  provider: string;

  @CreateDateColumn()
  createdAt: Date;
}
