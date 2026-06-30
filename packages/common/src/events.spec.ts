import { createEventEnvelope } from './events';

describe('events', () => {
  describe('createEventEnvelope', () => {
    it('should create an event envelope with correct metadata and payload', () => {
      const payload = { test: 'data' };
      const eventType = 'test.event';
      const correlationId = 'corr-123';
      const causationId = 'cause-456';

      const envelope = createEventEnvelope(eventType, payload, correlationId, causationId);

      expect(envelope).toBeDefined();
      expect(envelope.eventId).toBeDefined();
      expect(typeof envelope.eventId).toBe('string');
      expect(envelope.eventType).toBe(eventType);
      expect(envelope.version).toBe(1);
      expect(envelope.occurredAt).toBeDefined();
      expect(new Date(envelope.occurredAt).toString()).not.toBe('Invalid Date');
      expect(envelope.correlationId).toBe(correlationId);
      expect(envelope.causationId).toBe(causationId);
      expect(envelope.payload).toEqual(payload);
    });

    it('should generate a random correlationId if not provided', () => {
      const payload = { test: 'data' };
      const eventType = 'test.event';

      const envelope = createEventEnvelope(eventType, payload);

      expect(envelope.correlationId).toBeDefined();
      expect(typeof envelope.correlationId).toBe('string');
      expect(envelope.causationId).toBeNull();
    });
  });
});
