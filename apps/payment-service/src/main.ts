import 'dotenv/config';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { ValidationPipe } from '@nestjs/common';
import {
  OrderFlowLogger,
  HttpExceptionFilter,
  ResponseInterceptor,
  correlationMiddleware,
  metricsMiddleware,
  getMetrics,
  getMetricsContentType,
  setServiceHealthy,
} from '@orderflow/common';

process.env.SERVICE_NAME = 'payment-service';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  const logger = new OrderFlowLogger('PaymentService');
  app.useLogger(logger);

  app.use(correlationMiddleware);
  app.use(metricsMiddleware);

  app.use('/metrics', async (req: any, res: any) => {
    res.setHeader('Content-Type', getMetricsContentType());
    res.end(await getMetrics());
  });

  app.useGlobalPipes(new ValidationPipe({ transform: true, whitelist: true }));
  app.useGlobalFilters(new HttpExceptionFilter());
  app.useGlobalInterceptors(new ResponseInterceptor());

  const port = process.env.PORT || 3005;
  await app.listen(port);
  setServiceHealthy('payment-service');
  logger.log(`Payment Service is running on http://localhost:${port}`);
}
bootstrap();
