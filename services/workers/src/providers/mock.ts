import { createHmac, timingSafeEqual } from 'node:crypto';
import type { MessagingProvider, SendRequest, SendResult } from './types.js';

/**
 * In-memory mock provider. Never touches a network. Supports failure injection
 * and records every accepted send so tests can assert "exactly once".
 * Like real providers with idempotency support, a repeated idempotencyKey returns the original result.
 */
export class MockProvider implements MessagingProvider {
  readonly sent: (SendRequest & { id: string })[] = [];
  private byKey = new Map<string, SendResult>();
  /** queue of forced outcomes for the next N calls */
  failNext: ('transient' | 'permanent')[] = [];
  constructor(
    readonly name: string,
    readonly channel: 'whatsapp' | 'sms',
    private secret = 'mock-webhook-secret',
    private unitCostAgorot = channel === 'sms' ? 8 : 15, // placeholder, NOT a real price — see docs/PROVIDER_RESEARCH.md
  ) {}

  async send(req: SendRequest): Promise<SendResult> {
    const prior = this.byKey.get(req.idempotencyKey);
    if (prior && prior.ok) return prior;
    const forced = this.failNext.shift();
    if (forced === 'transient') return { ok: false, retryable: true, error: 'mock_503' };
    if (forced === 'permanent') return { ok: false, retryable: false, error: 'mock_invalid_recipient' };
    const id = `${this.name}-${this.sent.length + 1}`;
    this.sent.push({ ...req, id });
    const r: SendResult = { ok: true, providerMessageId: id, costAgorot: this.estimateCostAgorot(req.body) };
    this.byKey.set(req.idempotencyKey, r);
    return r;
  }

  sign(rawBody: string): string {
    return createHmac('sha256', this.secret).update(rawBody).digest('hex');
  }

  verifyWebhook(rawBody: string, signature: string | undefined): boolean {
    if (!signature || !/^[0-9a-f]{64}$/.test(signature)) return false;
    return timingSafeEqual(Buffer.from(this.sign(rawBody), 'hex'), Buffer.from(signature, 'hex'));
  }

  estimateCostAgorot(body: string): number {
    if (this.channel === 'sms') {
      // Hebrew => UCS-2: 70 chars single / 67 per segment
      const segs = body.length <= 70 ? 1 : Math.ceil(body.length / 67);
      return segs * this.unitCostAgorot;
    }
    return this.unitCostAgorot;
  }
}
