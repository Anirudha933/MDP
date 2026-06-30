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

process.env.SERVICE_NAME = 'catalog-service';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  const logger = new OrderFlowLogger('CatalogService');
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

  const port = process.env.PORT || 3002;
  await app.listen(port);
  setServiceHealthy('catalog-service');
  logger.log(`Catalog Service is running on http://localhost:${port}`);
}
bootstrap();
