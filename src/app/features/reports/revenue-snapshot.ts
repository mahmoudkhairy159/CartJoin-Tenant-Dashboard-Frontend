import { PaymentGatewayProvider } from '@domain/enums/payment-gateway-provider';

const providerLabels = {
  [PaymentGatewayProvider.COD]: 'payments.providers.cod',
  [PaymentGatewayProvider.BANK_TRANSFER]: 'payments.providers.bank_transfer',
  [PaymentGatewayProvider.PAYMOB]: 'payments.providers.paymob',
  [PaymentGatewayProvider.SYSTEM_CREDIT]: 'payments.providers.system_credit',
} satisfies Record<PaymentGatewayProvider, string>;

const refundLabels = {
  external: 'reports.refundMethods.external',
  wallet: 'reports.refundMethods.wallet',
  gift_card: 'reports.refundMethods.giftCard',
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function amountLines(value: unknown, labels: Record<string, string>) {
  // Empty PHP maps arrive as [], and older snapshots can contain retired providers.
  if (!isRecord(value)) {
    return [];
  }
  return Object.entries(value).flatMap(([key, amount]) =>
    typeof amount === 'string' || typeof amount === 'number'
      ? [
          {
            key,
            amount,
            label: Object.hasOwn(labels, key) ? labels[key] : null,
            fallback: key.replace(/_/g, ' '),
          },
        ]
      : [],
  );
}

/** Keep decimal strings verbatim. Totals across different currencies have no single unit. */
export function revenueSnapshot(data: Record<string, unknown>): Record<string, unknown> {
  const breakdown = data['by_currency'];
  if (!Array.isArray(breakdown)) {
    return data;
  }

  const rows = breakdown.filter(isRecord).map((row) => ({
    currency_code:
      row['currency_code'] || (row['currency_id'] == null ? '—' : '#' + row['currency_id']),
    paid_total: row['paid_total'],
    payment_count: row['payment_count'],
    gross_by_provider: amountLines(row['gross_by_provider'], providerLabels),
    refunded_total: row['refunded_total'],
    refunded_by_rail: amountLines(row['refunded_by_rail'], refundLabels),
    net_revenue: row['net_revenue'],
    net_external: row['net_external'],
  }));

  const result = { ...data };
  if (rows.length === 0) {
    delete result['by_currency'];
    return result;
  }
  if (rows.length > 1) {
    delete result['paid_total'];
    delete result['refunded_total'];
    delete result['net_revenue'];
  }
  return { ...result, by_currency: rows };
}
