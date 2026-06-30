import { Injectable, NotFoundException, OnModuleInit } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { CreateItemDto } from './dto/create-item.dto';
import { UpdateItemDto } from './dto/update-item.dto';
import { Item } from './item.entity';

@Injectable()
export class ItemsService implements OnModuleInit {
  constructor(
    @InjectRepository(Item)
    private readonly itemRepository: Repository<Item>,
  ) {}

  async onModuleInit() {
    const count = await this.itemRepository.count();
    if (count === 0) {
      await this.itemRepository.save([
        {
          id: 'item_1',
          name: 'Cloud Native Mug',
          description: 'High-quality ceramic mug for distributed coffee drinking.',
          price: 14.99,
          currency: 'USD',
          sku: 'ACC-MUG-001',
          category: 'Accessories',
        },
        {
          id: 'item_2',
          name: 'Kubernetes Sticker Pack',
          description: 'Die-cut vinyl stickers of your favorite cloud native tools.',
          price: 4.99,
          currency: 'USD',
          sku: 'ACC-STK-002',
          category: 'Accessories',
        },
      ]);
    }
  }

  async findAll(): Promise<Item[]> {
    return this.itemRepository.find();
  }

  async findOne(id: string): Promise<Item> {
    const item = await this.itemRepository.findOne({ where: { id } });
    if (!item) {
      throw new NotFoundException(`Item with ID ${id} not found`);
    }
    return item;
  }

  async create(dto: CreateItemDto): Promise<Item> {
    const count = await this.itemRepository.count();
    const id = `item_${count + 1}`;
    const newItem = this.itemRepository.create({
      id,
      ...dto,
    });
    return this.itemRepository.save(newItem);
  }

  async update(id: string, dto: UpdateItemDto): Promise<Item> {
    const item = await this.findOne(id);
    const updated = this.itemRepository.merge(item, dto);
    return this.itemRepository.save(updated);
  }

  async remove(id: string): Promise<void> {
    const item = await this.findOne(id);
    await this.itemRepository.remove(item);
  }
}
