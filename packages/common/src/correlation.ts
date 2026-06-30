import { AsyncLocalStorage } from 'async_hooks';
import * as crypto from 'crypto';

export interface CorrelationStoreData {
  correlationId: string;
}

export const correlationStore = new AsyncLocalStorage<CorrelationStoreData>();

/**
 * Returns the current request correlation ID from the AsyncLocalStorage store.
 */
export function getCorrelationId(): string | undefined {
  return correlationStore.getStore()?.correlationId;
}

/**
 * Express-compatible middleware to handle request correlation IDs.
 * Preserves the x-correlation-id header if present, or generates a new one,
 * attaches it to the response headers, and runs subsequent logic within the async store context.
 */
export function correlationMiddleware(req: any, res: any, next: () => void) {
  const correlationId = (req.headers['x-correlation-id'] as string) || crypto.randomUUID();
  req.headers['x-correlation-id'] = correlationId;
  res.setHeader('x-correlation-id', correlationId);
  correlationStore.run({ correlationId }, () => {
    next();
  });
}
