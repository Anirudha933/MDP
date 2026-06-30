import { IsNotEmpty, IsString, IsNumber, Min } from 'class-validator';

export class ProcessPaymentDto {
  @IsNotEmpty()
  @IsString()
  orderId: string;

  @IsNotEmpty()
  @IsNumber()
  @Min(0.01)
  amount: number;

  @IsNotEmpty()
  @IsString()
  currency: string;
}
