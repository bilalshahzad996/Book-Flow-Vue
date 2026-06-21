import Stripe from 'stripe';

function getStripe(): Stripe | null {
  if (!process.env.STRIPE_SECRET_KEY) return null;
  return new Stripe(process.env.STRIPE_SECRET_KEY);
}

export async function createPaymentIntent(opts: {
  amountCents: number;
  currency:    string;
  metadata:    Record<string, string>;
}): Promise<Stripe.PaymentIntent | null> {
  const stripe = getStripe();
  if (!stripe) return null;

  return stripe.paymentIntents.create({
    amount:   opts.amountCents,
    currency: opts.currency,
    automatic_payment_methods: { enabled: true },
    metadata: opts.metadata,
  });
}

export async function retrievePaymentIntent(id: string): Promise<Stripe.PaymentIntent | null> {
  const stripe = getStripe();
  if (!stripe) return null;
  return stripe.paymentIntents.retrieve(id);
}

export function constructWebhookEvent(
  payload: string | Buffer,
  signature: string,
): Stripe.Event | null {
  const stripe  = getStripe();
  const secret  = process.env.STRIPE_WEBHOOK_SECRET;
  if (!stripe || !secret) return null;

  try {
    return stripe.webhooks.constructEvent(payload, signature, secret);
  } catch {
    return null;
  }
}
