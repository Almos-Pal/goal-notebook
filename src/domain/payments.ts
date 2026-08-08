export type TransferInput = {
  amount: number;
  currency: 'HUF';
  idempotencyKey: string;
  memo: string;
};

export type TransferResult = {
  providerRef: string;
  status: 'succeeded' | 'pending' | 'failed';
};

export interface PaymentProvider {
  name: 'dry_run' | 'persely';
  transfer(input: TransferInput): Promise<TransferResult>;
}

/** Logs intended Persely deposits; moves 0 Ft. */
export class DryRunProvider implements PaymentProvider {
  name = 'dry_run' as const;

  async transfer(input: TransferInput): Promise<TransferResult> {
    const providerRef = `dry_${input.idempotencyKey}`;
    console.info('[DryRunProvider] would deposit to OTP Persely', {
      amount: input.amount,
      currency: input.currency,
      memo: input.memo,
      idempotencyKey: input.idempotencyKey,
    });
    return { providerRef, status: 'succeeded' };
  }
}

/**
 * Placeholder for live OTP Persely deposits.
 * Never call until Phase 4 + MONEY_MODE=live + kill switch off.
 */
export class PerselyLiveProvider implements PaymentProvider {
  name = 'persely' as const;

  async transfer(_input: TransferInput): Promise<TransferResult> {
    throw new Error(
      'Live Persely deposits are not implemented. Keep moneyMode=dry_run until Phase 4.',
    );
  }
}

export function createProvider(mode: 'dry_run' | 'live', killSwitch: boolean): PaymentProvider {
  if (mode === 'live' && !killSwitch) {
    return new PerselyLiveProvider();
  }
  return new DryRunProvider();
}
