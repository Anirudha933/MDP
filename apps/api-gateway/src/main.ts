import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { createProxyMiddleware } from 'http-proxy-middleware';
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

process.env.SERVICE_NAME = 'api-gateway';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  const logger = new OrderFlowLogger('ApiGateway');
  app.useLogger(logger);

  app.use(correlationMiddleware);
  app.use(metricsMiddleware);

  app.use('/metrics', async (req: any, res: any) => {
    res.setHeader('Content-Type', getMetricsContentType());
    res.end(await getMetrics());
  });

  app.useGlobalFilters(new HttpExceptionFilter());
  app.useGlobalInterceptors(new ResponseInterceptor());

  // Configure reverse proxies mapping /api/v1/<service> -> internal service local routes
  app.use(
    '/api/v1/auth',
    createProxyMiddleware({
      target: process.env.AUTH_SERVICE_URL || 'http://localhost:3001',
      changeOrigin: true,
      pathRewrite: { '^/api/v1': '' },
    }),
  );

  app.use(
    '/api/v1/items',
    createProxyMiddleware({
      target: process.env.CATALOG_SERVICE_URL || 'http://localhost:3002',
      changeOrigin: true,
      pathRewrite: { '^/api/v1': '' },
    }),
  );

  app.use(
    '/api/v1/inventory',
    createProxyMiddleware({
      target: process.env.INVENTORY_SERVICE_URL || 'http://localhost:3003',
      changeOrigin: true,
      pathRewrite: { '^/api/v1': '' },
    }),
  );

  app.use(
    '/api/v1/orders',
    createProxyMiddleware({
      target: process.env.ORDER_SERVICE_URL || 'http://localhost:3004',
      changeOrigin: true,
      pathRewrite: { '^/api/v1': '' },
    }),
  );

  app.use(
    '/api/v1/payments',
    createProxyMiddleware({
      target: process.env.PAYMENT_SERVICE_URL || 'http://localhost:3005',
      changeOrigin: true,
      pathRewrite: { '^/api/v1': '' },
    }),
  );

  app.use(
    '/api/v1/notifications',
    createProxyMiddleware({
      target: process.env.NOTIFICATION_SERVICE_URL || 'http://localhost:3006',
      changeOrigin: true,
      pathRewrite: { '^/api/v1': '' },
    }),
  );

  const port = process.env.PORT || 3000;
  await app.listen(port);
  setServiceHealthy('api-gateway');
  logger.log(`API Gateway is running on http://localhost:${port}`);
}
bootstrap();
