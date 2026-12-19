import type { DecodedTransaction } from './decodeTransaction';
import type { TokenConfig } from './formatTokenAmount';

export type ExpectedTransactionAction =
  | 'approve'
  | 'appeal_default'
  | 'cancel_invoice'
  | 'cast_vote'
  | 'claim_default'
  | 'create_proposal'
  | 'execute_proposal'
  | 'dispute_invoice'
  | 'fund_invoice'
  | 'mark_paid'
  | 'submit_invoice'
  | 'veto_proposal';

export type TransactionArgumentSemanticKind =
  | 'account'
  | 'invoiceId'
  | 'tokenAmount'
  | 'bps'
  | 'timestamp'
  | 'hash'
  | 'text'
  | 'number'
  | 'boolean'
  | 'other';

export interface TransactionArgumentSchema {
  name: string;
  kind: TransactionArgumentSemanticKind;
  tokenArgIndex?: number;
  invoiceToken?: boolean;
}

export interface TransactionPreviewContext {
  walletAddress?: string;
  invoiceToken?: TokenConfig;
}

export interface TransactionMismatch {
  key: `moneyFlows.preview.mismatch.${string}`;
  values?: Record<string, string | number>;
}

interface TransactionShape {
  argumentTypeVariants: string[][];
  argumentSchemas: TransactionArgumentSchema[][];
  functionName: ExpectedTransactionAction;
}

const EXPECTED_TRANSACTION_SHAPES: Record<ExpectedTransactionAction, TransactionShape> = {
  appeal_default: {
    functionName: 'appeal_default',
    argumentTypeVariants: [['u64', 'bytes']],
    argumentSchemas: [
      [
        { name: 'Invoice ID', kind: 'invoiceId' },
        { name: 'Evidence hash', kind: 'hash' },
      ],
    ],
  },
  claim_default: {
    functionName: 'claim_default',
    argumentTypeVariants: [['address', 'u64']],
    argumentSchemas: [
      [
        { name: 'Funder', kind: 'account' },
        { name: 'Invoice ID', kind: 'invoiceId' },
      ],
    ],
  },
  approve: {
    functionName: 'approve',
    argumentTypeVariants: [['address', 'address', 'i128', 'u32']],
    argumentSchemas: [
      [
        { name: 'Owner', kind: 'account' },
        { name: 'Spender', kind: 'account' },
        { name: 'Allowance', kind: 'tokenAmount', invoiceToken: true },
        { name: 'Expiration', kind: 'timestamp' },
      ],
    ],
  },
  cancel_invoice: {
    functionName: 'cancel_invoice',
    argumentTypeVariants: [['u64']],
    argumentSchemas: [[{ name: 'Invoice ID', kind: 'invoiceId' }]],
  },
  cast_vote: {
    functionName: 'cast_vote',
    argumentTypeVariants: [['address', 'u64', 'u32']],
    argumentSchemas: [
      [
        { name: 'Voter', kind: 'account' },
        { name: 'Proposal ID', kind: 'number' },
        { name: 'Vote choice', kind: 'number' },
      ],
    ],
  },
  // Governance mutations (#1044, #1045). Listing them here means the signing
  // preview validates a governance payload against its expected shape before
  // the user approves it, the same as the invoice actions.
  create_proposal: {
    functionName: 'create_proposal',
    argumentTypeVariants: [['address', 'u32', 'string', 'string', 'string']],
    argumentSchemas: [
      [
        { name: 'Proposer', kind: 'account' },
        { name: 'Proposal type', kind: 'number' },
        { name: 'Title', kind: 'text' },
        { name: 'Description', kind: 'text' },
        { name: 'Execution parameters', kind: 'text' },
      ],
    ],
  },
  execute_proposal: {
    functionName: 'execute_proposal',
    argumentTypeVariants: [['address', 'u64']],
    argumentSchemas: [
      [
        { name: 'Executor', kind: 'account' },
        { name: 'Proposal ID', kind: 'number' },
      ],
    ],
  },
  veto_proposal: {
    functionName: 'veto_proposal',
    argumentTypeVariants: [['address', 'u64', 'string']],
    argumentSchemas: [
      [
        { name: 'Voter', kind: 'account' },
        { name: 'Proposal ID', kind: 'number' },
        { name: 'Reason', kind: 'text' },
      ],
    ],
  },
  dispute_invoice: {
    functionName: 'dispute_invoice',
    argumentTypeVariants: [['u64', 'bytes']],
    argumentSchemas: [
      [
        { name: 'Invoice ID', kind: 'invoiceId' },
        { name: 'Reason hash', kind: 'hash' },
      ],
    ],
  },
  fund_invoice: {
    functionName: 'fund_invoice',
    argumentTypeVariants: [
      ['address', 'u64', 'i128'],
      ['address', 'u64', 'i128', 'bool'],
    ],
    argumentSchemas: [
      [
        { name: 'Funder', kind: 'account' },
        { name: 'Invoice ID', kind: 'invoiceId' },
        { name: 'Amount', kind: 'tokenAmount', invoiceToken: true },
      ],
      [
        { name: 'Funder', kind: 'account' },
        { name: 'Invoice ID', kind: 'invoiceId' },
        { name: 'Amount', kind: 'tokenAmount', invoiceToken: true },
        { name: 'Oracle verification', kind: 'boolean' },
      ],
    ],
  },
  mark_paid: {
    functionName: 'mark_paid',
    argumentTypeVariants: [['u64', 'i128']],
    argumentSchemas: [
      [
        { name: 'Invoice ID', kind: 'invoiceId' },
        { name: 'Paid amount', kind: 'tokenAmount', invoiceToken: true },
      ],
    ],
  },
  submit_invoice: {
    functionName: 'submit_invoice',
    argumentTypeVariants: [
      ['address', 'address', 'i128', 'u64', 'u32'],
      ['address', 'address', 'i128', 'u64', 'u32', 'address'],
      ['address', 'address', 'i128', 'u64', 'u32', 'address', 'vec'],
    ],
    argumentSchemas: [
      [
        { name: 'Freelancer', kind: 'account' },
        { name: 'Payer', kind: 'account' },
        { name: 'Amount', kind: 'tokenAmount', tokenArgIndex: 5 },
        { name: 'Due date', kind: 'timestamp' },
        { name: 'Discount rate', kind: 'bps' },
      ],
      [
        { name: 'Freelancer', kind: 'account' },
        { name: 'Payer', kind: 'account' },
        { name: 'Amount', kind: 'tokenAmount', tokenArgIndex: 5 },
        { name: 'Due date', kind: 'timestamp' },
        { name: 'Discount rate', kind: 'bps' },
        { name: 'Token', kind: 'account' },
      ],
      [
        { name: 'Freelancer', kind: 'account' },
        { name: 'Payer', kind: 'account' },
        { name: 'Amount', kind: 'tokenAmount', tokenArgIndex: 5 },
        { name: 'Due date', kind: 'timestamp' },
        { name: 'Discount rate', kind: 'bps' },
        { name: 'Token', kind: 'account' },
        { name: 'Referral code', kind: 'text' },
      ],
    ],
  },
};

export function getTransactionArgumentSchemas(
  action: ExpectedTransactionAction,
  argumentCount?: number
): readonly TransactionArgumentSchema[] {
  const shape = EXPECTED_TRANSACTION_SHAPES[action];
  if (!shape) return [];

  const variantIndex =
    argumentCount === undefined
      ? 0
      : shape.argumentTypeVariants.findIndex((types) => types.length === argumentCount);

  return variantIndex >= 0 ? (shape.argumentSchemas[variantIndex] ?? []) : [];
}

/**
 * Returns translatable discrepancies between the UI action and the decoded XDR (#1291).
 *
 * Behavior & invariants:
 * - Advisory & non-blocking: returns warnings (translation key and values) for `TransactionPreviewModal`
 *   to display; never mutates state or silently blocks legitimate repeated actions.
 * - Non-bypassable shape lookup: uses `Object.prototype.hasOwnProperty` so prototype
 *   keys cannot resolve to an undefined shape or throw.
 * - Contract-invocation enforcement: all `ExpectedTransactionAction` shapes require a
 *   single Soroban contract call with a decoded target contract address, matching
 *   function name, and matching argument type tuple.
 * - Residual risk: when `expectedAction` is omitted (`undefined`), this function returns
 *   `[]` and relies on `TransactionPreviewModal` displaying the decoded operations/raw XDR.
 */
export function findTransactionPatternMismatches(
  decoded: DecodedTransaction | null,
  expectedAction?: ExpectedTransactionAction
): TransactionMismatch[] {
  if (!expectedAction) return [];
  if (!decoded) return [{ key: 'moneyFlows.preview.mismatch.notDecoded' }];

  if (!Object.prototype.hasOwnProperty.call(EXPECTED_TRANSACTION_SHAPES, expectedAction)) {
    return [
      {
        key: 'moneyFlows.preview.mismatch.unknownAction',
        values: { action: String(expectedAction) },
      },
    ];
  }

  const expected = EXPECTED_TRANSACTION_SHAPES[expectedAction];
  const mismatches: TransactionMismatch[] = [];

  if (decoded.operations.length !== 1) {
    mismatches.push({
      key: 'moneyFlows.preview.mismatch.operationCount',
      values: { expected: expected.functionName, found: decoded.operations.length },
    });
  }

  const operation = decoded.operations[0];
  if (!operation) return mismatches;

  if (!operation.contract) {
    mismatches.push({ key: 'moneyFlows.preview.mismatch.noContract' });
  }

  if (operation.functionName !== expected.functionName) {
    mismatches.push({
      key: 'moneyFlows.preview.mismatch.wrongFunction',
      values: { expected: expected.functionName, actual: operation.functionName },
    });
  }

  const actualArgumentTypes = operation.args.map((argument) => argument.type);
  const shapeMatches = expected.argumentTypeVariants.some(
    (argumentTypes) =>
      actualArgumentTypes.length === argumentTypes.length &&
      actualArgumentTypes.every((type, index) => type === argumentTypes[index])
  );
  if (!shapeMatches) {
    mismatches.push({
      key: 'moneyFlows.preview.mismatch.wrongArguments',
      values: {
        expected: expected.argumentTypeVariants.map((types) => types.join(', ')).join(') | ('),
        actual: actualArgumentTypes.join(', '),
      },
    });
  }

  return mismatches;
}
