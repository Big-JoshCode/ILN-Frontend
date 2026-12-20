/** Mainnet configuration guard. Kept pure so build and boot paths share it. */
export type NetworkEnvironment = Record<string, string | undefined>;

const MAINNET_PASSPHRASE = 'Public Global Stellar Network ; September 2015';
const TESTNET_CONTRACT = 'CD3TE3IAHM737P236XZL2OYU275ZKD6MN7YH7PYYAXYIGEH55OPEWYJC';
const TESTNET_USDC = 'CCW67TSZV3SSS2HXMBQ5JFGCKJNXKZM7UQUWUZPUTHXSTZLEO7SJMI75';
const TESTNET_EURC_ISSUER = 'GDHU6WRG4IEQXM5NZ4BMPKOXHW76MZM4Y2IEMFDVXBSDP6SJY4ITNPP';
const PLACEHOLDER_ADMIN = 'GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF';

export function validateNetworkConfig(source: NetworkEnvironment, production = false): void {
  if (production && source.NEXT_PUBLIC_API_MOCKING === 'enabled') {
    throw new Error('Invalid production configuration: NEXT_PUBLIC_API_MOCKING must not be enabled.');
  }
  if (source.NEXT_PUBLIC_NETWORK_PASSPHRASE !== MAINNET_PASSPHRASE) return;

  const required = [
    'NEXT_PUBLIC_CONTRACT_ID',
    'NEXT_PUBLIC_GOVERNANCE_CONTRACT_ID',
    'NEXT_PUBLIC_ILN_TOKEN_CONTRACT_ID',
    'NEXT_PUBLIC_TESTNET_USDC_TOKEN_ID',
    'NEXT_PUBLIC_TESTNET_EURC_TOKEN_ID',
    'NEXT_PUBLIC_RPC_URL',
    'NEXT_PUBLIC_INDEXER_API_URL',
    'NEXT_PUBLIC_INDEXER_WS_URL',
    'NEXT_PUBLIC_GOVERNANCE_ADMIN_ADDRESS',
  ];
  const missing = required.filter((key) => !source[key]?.trim());
  if (missing.length) throw new Error(`Invalid mainnet configuration: explicitly set ${missing.join(', ')}.`);

  const invoice = source.NEXT_PUBLIC_CONTRACT_ID!;
  const governance = source.NEXT_PUBLIC_GOVERNANCE_CONTRACT_ID!;
  const token = source.NEXT_PUBLIC_ILN_TOKEN_CONTRACT_ID!;
  if ([invoice, governance, token].some((id) => id === TESTNET_CONTRACT)) {
    throw new Error('Invalid mainnet configuration: a contract ID is the known testnet default.');
  }
  if (source.NEXT_PUBLIC_TESTNET_USDC_TOKEN_ID === TESTNET_USDC || source.NEXT_PUBLIC_TESTNET_EURC_TOKEN_ID === TESTNET_EURC_ISSUER) {
    throw new Error('Invalid mainnet configuration: a token ID is the known testnet default.');
  }
  if (new Set([invoice, governance, token]).size !== 3) {
    throw new Error('Invalid mainnet configuration: invoice, governance, and ILN token contract IDs must be distinct.');
  }
  if (source.NEXT_PUBLIC_GOVERNANCE_ADMIN_ADDRESS === PLACEHOLDER_ADMIN) {
    throw new Error('Invalid mainnet configuration: governance admin address is the placeholder default.');
  }
  for (const key of ['NEXT_PUBLIC_RPC_URL', 'NEXT_PUBLIC_INDEXER_API_URL']) {
    if (!source[key]!.startsWith('https://')) throw new Error(`Invalid mainnet configuration: ${key} must use https://.`);
  }
  if (!source.NEXT_PUBLIC_INDEXER_WS_URL!.startsWith('wss://')) {
    throw new Error('Invalid mainnet configuration: NEXT_PUBLIC_INDEXER_WS_URL must use wss://.');
  }
}
