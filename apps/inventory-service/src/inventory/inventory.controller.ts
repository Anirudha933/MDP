import { Controller, Get, Post, Param, Body, UseGuards } from '@nestjs/common';
import { InventoryService } from './inventory.service';
import { ReserveInventoryDto } from './dto/reserve-inventory.dto';
import { ReleaseInventoryDto } from './dto/release-inventory.dto';
import { JwtAuthGuard } from '@orderflow/common';

@Controller('inventory')
@UseGuards(JwtAuthGuard)
export class InventoryController {
  constructor(private readonly inventoryService: InventoryService) {}

  @Get(':itemId')
  getAvailability(@Param('itemId') itemId: string) {
    return this.inventoryService.getAvailability(itemId);
  }

  @Post('reserve')
  reserve(@Body() dto: ReserveInventoryDto) {
    return this.inventoryService.reserve(dto);
  }

  @Post('release')
  release(@Body() dto: ReleaseInventoryDto) {
    return this.inventoryService.release(dto);
  }
}
