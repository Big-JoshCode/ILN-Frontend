import i18n from '@/i18n';
import { CONTRACT_ERROR_CODES } from './error-codes.generated';

export const ENTRYPOINT_MISSING_PATTERN =
  /WasmVm.*MissingValue|MissingValue.*WasmVm|non-existent (?:export|function)|missing (?:export|function)/i;

/** Frontend-only codes that are matched by name and have no contract number. */
type ClientErrorCode =
  | 'InvoiceAlreadyPaid'
  | 'InvoiceCancelled'
  | 'CapExceeded'
  | 'InsufficientLiquidity'
  | 'InsufficientBalance'
  | 'TokenNotSupported'
  | 'InvalidInvoiceState';

export type ContractErrorCode =
  | (typeof CONTRACT_ERROR_CODES)[keyof typeof CONTRACT_ERROR_CODES]
  | ClientErrorCode;

export interface ContractErrorInfo {
  title: string;
  message: string;
  remediation?: string;
}

/**
 * Copy lives in the locale files. Getters resolve it on each read, so consumers
 * of the map always see the active language.
 */
function contractError(code: string, group?: 'adminConfig' | 'multisig' | 'internal') {
  const body = group ? `contractErrorGroups.${group}` : `contractErrors.${code}`;
  return {
    get title() {
      return i18n.t(`contractErrors.${code}.title`);
    },
    get message() {
      return i18n.t(`${body}.message`);
    },
    get remediation() {
      return i18n.t(`${body}.remediation`);
    },
  } satisfies ContractErrorInfo;
}

export const CONTRACT_ERROR_MAP: Record<ContractErrorCode, ContractErrorInfo> = {
  InvalidDiscountRate: contractError('InvalidDiscountRate'),
  Unauthorized: contractError('Unauthorized'),
  InvoiceNotFound: contractError('InvoiceNotFound'),
  AlreadyFunded: contractError('AlreadyFunded'),
  AlreadyPaid: contractError('AlreadyPaid'),
  InvoiceAlreadyPaid: contractError('InvoiceAlreadyPaid'),
  NotFunded: contractError('NotFunded'),
  InvalidAmount: contractError('InvalidAmount'),
  InvalidDueDate: contractError('InvalidDueDate'),
  InvoiceDefaulted: contractError('InvoiceDefaulted'),
  NothingToClaim: contractError('NothingToClaim'),
  NotYetDefaulted: contractError('NotYetDefaulted'),
  OverfundingRejected: contractError('OverfundingRejected'),
  InvoiceExpired: contractError('InvoiceExpired'),
  BatchTooLarge: contractError('BatchTooLarge'),
  InvoiceCancelled: contractError('InvoiceCancelled'),
  AlreadyCancelled: contractError('AlreadyCancelled'),
  AlreadyInitialized: contractError('AlreadyInitialized'),
  AlreadyAppealed: contractError('AlreadyAppealed'),
  AppealWindowClosed: contractError('AppealWindowClosed'),
  NotDefaulted: contractError('NotDefaulted'),
  AlreadyInQueue: contractError('AlreadyInQueue'),
  NotApprovedFunder: contractError('NotApprovedFunder'),
  InvoiceAppealed: contractError('InvoiceAppealed'),
  AlreadyDisputed: contractError('AlreadyDisputed'),
  NotDisputed: contractError('NotDisputed'),
  InvoiceDisputed: contractError('InvoiceDisputed'),
  DueDateTooSoon: contractError('DueDateTooSoon'),
  DueDateTooFar: contractError('DueDateTooFar'),
  SelfInvoice: contractError('SelfInvoice'),
  OverpaymentRejected: contractError('OverpaymentRejected'),
  PayerReputationTooLow: contractError('PayerReputationTooLow'),
  PayerUnverified: contractError('PayerUnverified'),
  OracleDataStale: contractError('OracleDataStale'),
  OracleCircuitOpen: contractError('OracleCircuitOpen'),
  CapExceeded: contractError('CapExceeded'),
  MaxInvoiceAmountExceeded: contractError('MaxInvoiceAmountExceeded'),
  GlobalVolumeCapExceeded: contractError('GlobalVolumeCapExceeded'),
  QueueNotMature: contractError('QueueNotMature'),
  InsufficientLiquidity: contractError('InsufficientLiquidity'),
  InsufficientBalance: contractError('InsufficientBalance'),
  ArithmeticOverflow: contractError('ArithmeticOverflow'),
  TokenNotSupported: contractError('TokenNotSupported'),
  ContractPaused: contractError('ContractPaused'),
  InvalidInvoiceState: contractError('InvalidInvoiceState'),
  FeeOnTransferToken: contractError('FeeOnTransferToken'),
  InvalidMultisigConfig: contractError('InvalidMultisigConfig'),
  AccountFrozen: contractError('AccountFrozen'),
  AmountTooSmall: contractError('AmountTooSmall'),
  RateLimited: contractError('RateLimited'),
  NoPriceSource: contractError('NoPriceSource'),
  AllPriceSourcesRejected: contractError('AllPriceSourcesRejected'),
  PriceQuorumNotMet: contractError('PriceQuorumNotMet'),
  InsufficientTwapObservations: contractError('InsufficientTwapObservations'),
  OracleTimestampRegression: contractError('OracleTimestampRegression'),
  OracleDuplicateUpdate: contractError('OracleDuplicateUpdate'),
  TokenDecimalsUnavailable: contractError('TokenDecimalsUnavailable'),
  TokenDecimalsNotConfigured: contractError('TokenDecimalsNotConfigured'),
  TokenAuthorizationUnavailable: contractError('TokenAuthorizationUnavailable'),
  InsufficientContractBalance: contractError('InsufficientContractBalance'),
  QueueFull: contractError('QueueFull'),
  ScoreBelowTieMargin: contractError('ScoreBelowTieMargin'),
  QueueNotStalled: contractError('QueueNotStalled'),
  Reentrancy: contractError('Reentrancy', 'internal'),
  QueueIndexOutOfBounds: contractError('QueueIndexOutOfBounds', 'internal'),
  FunderIndexOutOfBounds: contractError('FunderIndexOutOfBounds', 'internal'),
  QueueStateArchived: contractError('QueueStateArchived', 'internal'),
  IncompatibleInterfaceVersion: contractError('IncompatibleInterfaceVersion', 'adminConfig'),
  InvalidTwapWindow: contractError('InvalidTwapWindow', 'adminConfig'),
  InvalidDecayRate: contractError('InvalidDecayRate', 'adminConfig'),
  InvalidRepThreshold: contractError('InvalidRepThreshold', 'adminConfig'),
  InvalidTokenDecimals: contractError('InvalidTokenDecimals', 'adminConfig'),
  TooManyPriceSources: contractError('TooManyPriceSources', 'adminConfig'),
  TooManyIdentityOracles: contractError('TooManyIdentityOracles', 'adminConfig'),
  InvalidIdentityQuorum: contractError('InvalidIdentityQuorum', 'adminConfig'),
  TooManyFeeTiers: contractError('TooManyFeeTiers', 'adminConfig'),
  InvalidFeeRate: contractError('InvalidFeeRate', 'adminConfig'),
  UpgradeRemovesTtlFields: contractError('UpgradeRemovesTtlFields', 'adminConfig'),
  RollbackUnsafe: contractError('RollbackUnsafe', 'adminConfig'),
  MultisigAlreadyConfigured: contractError('MultisigAlreadyConfigured', 'multisig'),
  MultisigNotConfigured: contractError('MultisigNotConfigured', 'multisig'),
  NotAuthorizedSigner: contractError('NotAuthorizedSigner', 'multisig'),
  DuplicateProposal: contractError('DuplicateProposal', 'multisig'),
  ProposalNotFound: contractError('ProposalNotFound', 'multisig'),
  ProposalAlreadyExecuted: contractError('ProposalAlreadyExecuted', 'multisig'),
  ProposalExpired: contractError('ProposalExpired', 'multisig'),
  AlreadySigned: contractError('AlreadySigned', 'multisig'),
  ThresholdNotReached: contractError('ThresholdNotReached', 'multisig'),
  RotationAlreadyPending: contractError('RotationAlreadyPending', 'multisig'),
  RotationNotFound: contractError('RotationNotFound', 'multisig'),
  RotationTimelockNotExpired: contractError('RotationTimelockNotExpired', 'multisig'),
};

export const UNKNOWN_CONTRACT_ERROR: ContractErrorInfo = contractError('Unknown');

const ERROR_CODE_KEYS = (Object.keys(CONTRACT_ERROR_MAP) as ContractErrorCode[]).sort(
  (a, b) => b.length - a.length
);

const CONTRACT_ERROR_NUMBERS: Readonly<Record<number, ContractErrorCode>> = CONTRACT_ERROR_CODES;

/**
 * Attempts to extract a known ContractErrorCode from a variety of error shapes.
 */
export function parseContractError(error: unknown): ContractErrorCode | null {
  if (!error) return null;

  // Gather strings to search in
  const representations: string[] = [];

  if (typeof error === 'string') {
    representations.push(error);
  } else if (error instanceof Error) {
    representations.push(error.message);
    representations.push(error.name);
  } else if (typeof error === 'object') {
    try {
      // In Soroban, errors sometimes come back as JSON payloads
      representations.push(JSON.stringify(error));

      const record = error as Record<string, unknown>;
      if (typeof record.message === 'string') representations.push(record.message);
      if (typeof record.error === 'string') representations.push(record.error);
    } catch {
      // Ignore stringify errors (e.g. circular refs)
    }
  }

  // Soroban host errors carry only the number, e.g. Error(Contract, #71),
  // so it is authoritative over any variant name found in the surrounding text.
  for (const rep of representations) {
    const match = /Error\(Contract,\s*#(\d+)\)/.exec(rep);
    const code = match && CONTRACT_ERROR_NUMBERS[Number(match[1])];
    if (code) return code;
  }

  for (const code of ERROR_CODE_KEYS) {
    if (representations.some((rep) => rep.includes(code))) return code;
  }

  // Natural-language cap mentions.
  if (representations.some((rep) => /\b(?:cap[_\s-]?exceeded)\b/i.test(rep))) {
    return 'CapExceeded';
  }

  return null;
}
