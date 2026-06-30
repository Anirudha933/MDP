import * as client from 'prom-client';

// Safely collect default metrics once
if (!client.register.getSingleMetric('process_cpu_user_seconds_total')) {
  client.collectDefaultMetrics({ prefix: 'orderflow_' });
}

// Helpers to prevent duplicate registration errors
function getOrCreateCounter(config: client.CounterConfiguration<string>): client.Counter<string> {
  const existing = client.register.getSingleMetric(config.name);
  if (existing) {
    return existing as client.Counter<string>;
  }
  return new client.Counter(config);
}

function getOrCreateHistogram(config: client.HistogramConfiguration<string>): client.Histogram<string> {
  const existing = client.register.getSingleMetric(config.name);
  if (existing) {
    return existing as client.Histogram<string>;
  }
  return new client.Histogram(config);
}

function getOrCreateGauge(config: client.GaugeConfiguration<string>): client.Gauge<string> {
  const existing = client.register.getSingleMetric(config.name);
  if (existing) {
    return existing as client.Gauge<string>;
  }
  return new client.Gauge(config);
}

// HTTP Metrics
export const httpRequestCounter = getOrCreateCounter({
  name: 'http_requests_total',
  help: 'Total number of HTTP requests',
  labelNames: ['service', 'method', 'route', 'status_code'],
});

export const httpRequestDurationHistogram = getOrCreateHistogram({
  name: 'http_request_duration_seconds',
  help: 'Duration of HTTP requests in seconds',
  labelNames: ['service', 'method', 'route', 'status_code'],
  buckets: [0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10],
});

export const httpErrorCounter = getOrCreateCounter({
  name: 'http_errors_total',
  help: 'Total number of HTTP errors (status >= 400)',
  labelNames: ['service', 'method', 'route', 'status_code'],
});

export const serviceHealthGauge = getOrCreateGauge({
  name: 'service_health_status',
  help: 'Service health status (1 = healthy, 0 = unhealthy)',
  labelNames: ['service'],
});

// Business Metrics
export const ordersCreatedCounter = getOrCreateCounter({
  name: 'orderflow_orders_created_total',
  help: 'Total number of orders created and persisted',
});

export const ordersFailedCounter = getOrCreateCounter({
  name: 'orderflow_orders_failed_total',
  help: 'Total number of orders failed',
});

export const paymentsCompletedCounter = getOrCreateCounter({
  name: 'orderflow_payments_completed_total',
  help: 'Total number of payments completed and persisted',
});

export const inventoryReservationFailuresCounter = getOrCreateCounter({
  name: 'orderflow_inventory_reservation_failures_total',
  help: 'Total number of inventory reservation failures',
});

/**
 * Increments service health status gauge to 1.
 */
export function setServiceHealthy(serviceName: string) {
  serviceHealthGauge.set({ service: serviceName }, 1);
}

/**
 * Increments service health status gauge to 0.
 */
export function setServiceUnhealthy(serviceName: string) {
  serviceHealthGauge.set({ service: serviceName }, 0);
}

/**
 * Express middleware to record HTTP metrics.
 */
export function metricsMiddleware(req: any, res: any, next: () => void) {
  const serviceName = process.env.SERVICE_NAME || 'unknown-service';
  const start = process.hrtime();

  res.on('finish', () => {
    const diff = process.hrtime(start);
    const duration = diff[0] + diff[1] / 1e9;
    const method = req.method;
    // req.route is populated by express if the request matched a route handler
    const route = req.route ? req.route.path : 'unknown';
    const statusCode = res.statusCode.toString();

    // Record request count and duration
    httpRequestCounter.inc({ service: serviceName, method, route, status_code: statusCode });
    httpRequestDurationHistogram.observe({ service: serviceName, method, route, status_code: statusCode }, duration);

    // Record error count if >= 400
    if (res.statusCode >= 400) {
      httpErrorCounter.inc({ service: serviceName, method, route, status_code: statusCode });
    }
  });

  next();
}

/**
 * Returns formatted metrics string.
 */
export async function getMetrics(): Promise<string> {
  return client.register.metrics();
}

/**
 * Returns metrics content type.
 */
export function getMetricsContentType(): string {
  return client.register.contentType;
}

/**
 * Export helpers to easily increment business metrics from individual microservices
 */
export const businessMetrics = {
  incrementOrdersCreated() {
    ordersCreatedCounter.inc();
  },
  incrementOrdersFailed() {
    ordersFailedCounter.inc();
  },
  incrementPaymentsCompleted() {
    paymentsCompletedCounter.inc();
  },
  incrementInventoryReservationFailures() {
    inventoryReservationFailuresCounter.inc();
  },
};
