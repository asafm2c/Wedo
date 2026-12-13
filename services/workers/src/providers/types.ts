import type { Channel } from '@wedo/shared';

export interface SendRequest {
  to: string; // E.164
  body: string;
  /** Provider-side idempotency key (passed through where the provider supports it). */
  idempotencyKey: string;
  mediaUrl?: string;
  /** Quick-reply buttons (WhatsApp: max 3). Channels without buttons ignore them; the body must stand on its own. */
  buttons?: { id: string; title: string }[];
}

export type SendResult =
  | { ok: true; providerMessageId: string; costAgorot: number }
  | { ok: false; retryable: boolean; error: string };

/** Swap-able provider contract (ADR-0005). Real adapters: Meta WhatsApp Cloud API, an Israeli SMS gateway, Twilio, etc. */
export interface MessagingProvider {
  readonly name: string;
  readonly channel: Exclude<Channel, 'voice' | 'manual_link'>;
  send(req: SendRequest): Promise<SendResult>;
  /** Verify a webhook signature over the raw body. */
  verifyWebhook(rawBody: string, signature: string | undefined): boolean;
  estimateCostAgorot(body: string): number;
}
