import { RpcTimeoutError } from './rpc-client';

export interface ContractErrorResult {
  code: string;
  message: string;
  userFriendlyMessage: string;
  originalError: unknown;
}

/**
 * Standardized error handling and formatting utility for Soroban smart contract interactions.
 */
export function formatContractError(error: unknown): ContractErrorResult {
  if (!error) {
    return {
      code: 'UNKNOWN_ERROR',
      message: 'An unknown error occurred',
      userFriendlyMessage: 'An unexpected error occurred. Please try again.',
      originalError: error,
    };
  }

  const message = error instanceof Error ? error.message : String(error);

  if (/user rejected|user denied|declined/i.test(message)) {
    return {
      code: 'USER_REJECTED',
      message,
      userFriendlyMessage: 'Transaction signature was rejected in your wallet.',
      originalError: error,
    };
  }

  if (/insufficient balance|exceeds balance|low balance/i.test(message)) {
    return {
      code: 'INSUFFICIENT_FUNDS',
      message,
      userFriendlyMessage: 'Insufficient balance to complete the contract operation.',
      originalError: error,
    };
  }

  if (\b404\b|account[^.]*?(not found|does not exist|not funded|unfunded)|not funded/i.test(message)) {
    return {
      code: 'ACCOUNT_NOT_FOUND',
      message,
      userFriendlyMessage:
        'This account is not funded on this network. Fund it first, then try again.',
      originalError: error,
    };
  }

  if (/network unavailable|network unreachable|rpc unreachable/i.test(message)) {
    return {
      code: 'NETWORK_UNAVAILABLE',
      message,
      userFriendlyMessage: 'The network is unavailable right now. Please try again later.',
      originalError: error,
    };
  }

  if (
    /CapExceeded|MaxInvoiceAmountExceeded|GlobalVolumeCapExceeded|cap\s*exceeded|Error\(Contract,\s*#(?:44|45)\)/i.test(
      message
    )
  ) {
    return {
      code: 'CAP_EXCEEDED',
      message,
      userFriendlyMessage:
        'The invoice amount or protocol TVL exceeds the active launch cap set by governance.',
      originalError: error,
    };
  }

  if (/HostError|Simulation|TransactionSimulationFailed/i.test(message)) {
    return {
      code: 'SIMULATION_FAILED',
      message,
      userFriendlyMessage: 'Contract simulation failed. Please check transaction parameters.',
      originalError: error,
    };
  }

  if (error instanceof RpcTimeoutError || /RpcTimeoutError|timed out after \d+ ms/i.test(message)) {
    return {
      code: 'RPC_TIMEOUT',
      message,
      userFriendlyMessage: 'The network is slow to respond. Please try again in a moment.',
      originalError: error,
    };
  }

  if (/timeout|expired|deadline/i.test(message)) {
    return {
      code: 'TRANSACTION_TIMEOUT',
      message,
      userFriendlyMessage: 'Transaction timed out while waiting for network confirmation.',
      originalError: error,
    };
  }

  return {
    code: 'CONTRACT_EXECUTION_ERROR',
    message,
    userFriendlyMessage: message || 'Contract operation failed.',
    originalError: error,
  };
}
