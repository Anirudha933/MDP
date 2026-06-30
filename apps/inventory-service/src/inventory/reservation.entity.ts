import { Entity, PrimaryGeneratedColumn, Column, Index } from 'typeorm';

@Entity('inventory_reservations')
export class InventoryReservation {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  @Index()
  orderId: string;

  @Column()
  itemId: string;

  @Column({ type: 'int' })
  quantity: number;
}
