import type { RulePack } from '@maskrail/core'
import { luhnCheck } from './validators.js'

const stripeSecretExample = ['sk', 'live', 'a'.repeat(24)].join('_')
const stripePublishableExample = ['pk', 'live', 'a'.repeat(24)].join('_')

export const paymentsPack: RulePack = {
  id: 'payments',
  name: 'Payments',
  description: 'Payment provider keys and billing service credentials.',
  defaultEnabled: true,
  examples: [stripeSecretExample, '4242 4242 4242 4242'],
  rules: [
    {
      id: 'stripe-secret-key',
      name: 'Stripe Secret / Restricted Key',
      description: 'Stripe secret or restricted API key.',
      risk: 'high',
      category: 'credential',
      pattern: /\b(?:sk|rk)_(?:live|test)_[A-Za-z0-9]{16,}\b/g,
      placeholder: 'STRIPE_SECRET_KEY',
      priority: 75,
      preserve: 'structure',
      examples: [stripeSecretExample],
    },
    {
      id: 'stripe-webhook-secret',
      name: 'Stripe Webhook Signing Secret',
      description: 'Stripe webhook endpoint signing secret (whsec_).',
      risk: 'high',
      category: 'credential',
      pattern: /\bwhsec_[A-Za-z0-9]{24,}\b/g,
      placeholder: 'STRIPE_WEBHOOK_SECRET',
      priority: 78,
      preserve: 'structure',
      examples: [['whsec', 'a'.repeat(32)].join('_')],
    },
    {
      id: 'stripe-publishable-key',
      name: 'Stripe Publishable Key',
      description: 'Stripe publishable key. Lower risk than secret keys, but still useful to flag in shared logs.',
      risk: 'low',
      category: 'metadata',
      pattern: /\bpk_(?:live|test)_[A-Za-z0-9]{16,}\b/g,
      placeholder: 'STRIPE_PUBLISHABLE_KEY',
      priority: 10,
      preserve: 'none',
      examples: [stripePublishableExample],
    },
    {
      id: 'payment-card-number',
      name: 'Payment Card Number',
      description: 'Luhn-valid payment card number with optional separators.',
      risk: 'high',
      category: 'identity',
      pattern: /\b\d(?:[ -]?\d){12,18}\b/g,
      placeholder: 'PAYMENT_CARD',
      priority: 40,
      validate: luhnCheck,
      preserve: 'partial',
      examples: ['4242 4242 4242 4242'],
    },
  ],
}
