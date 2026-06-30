import { IsNotEmpty, IsString, IsInt, Min } from 'class-validator';

export class ReserveInventoryDto {
  @IsNotEmpty()
  @IsString()
  itemId: string;

  @IsNotEmpty()
  @IsInt()
  @Min(1)
  quantity: number;
}
