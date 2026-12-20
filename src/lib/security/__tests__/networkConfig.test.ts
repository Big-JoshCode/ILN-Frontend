import { describe, expect, it } from 'vitest';
import { validateNetworkConfig } from '../networkConfig';

const completeMainnet = {
  NEXT_PUBLIC_NETWORK_PASSPHRASE: 'Public Global Stellar Network ; September 2015',
  NEXT_PUBLIC_CONTRACT_ID: 'C-INVOICE',
  NEXT_PUBLIC_GOVERNANCE_CONTRACT_ID: 'C-GOVERNANCE',
  NEXT_PUBLIC_ILN_TOKEN_CONTRACT_ID: 'C-TOKEN',
  NEXT_PUBLIC_TESTNET_USDC_TOKEN_ID: 'C-USDC',
  NEXT_PUBLIC_TESTNET_EURC_TOKEN_ID: 'C-EURC',
  NEXT_PUBLIC_RPC_URL: 'https://rpc.example.com',
  NEXT_PUBLIC_INDEXER_API_URL: 'https://indexer.example.com',
  NEXT_PUBLIC_INDEXER_WS_URL: 'wss://indexer.example.com/ws',
  NEXT_PUBLIC_GOVERNANCE_ADMIN_ADDRESS: 'G-ADMIN',
};

describe('validateNetworkConfig', () => {
  it('allows a complete distinct mainnet configuration', () => {
    expect(() => validateNetworkConfig(completeMainnet, true)).not.toThrow();
  });
  it('rejects missing mainnet values', () => {
    const config = { ...completeMainnet };
    delete (config as Partial<typeof config>).NEXT_PUBLIC_RPC_URL;
    expect(() => validateNetworkConfig(config)).toThrow(/NEXT_PUBLIC_RPC_URL/);
  });
  it('rejects the known testnet invoice contract on mainnet', () => {
    expect(() => validateNetworkConfig({ ...completeMainnet, NEXT_PUBLIC_CONTRACT_ID: 'CD3TE3IAHM737P236XZL2OYU275ZKD6MN7YH7PYYAXYIGEH55OPEWYJC' })).toThrow(/testnet default/);
  });
  it('rejects shared contract IDs and the placeholder admin', () => {
    expect(() => validateNetworkConfig({ ...completeMainnet, NEXT_PUBLIC_ILN_TOKEN_CONTRACT_ID: 'C-INVOICE' })).toThrow(/distinct/);
    expect(() => validateNetworkConfig({ ...completeMainnet, NEXT_PUBLIC_GOVERNANCE_ADMIN_ADDRESS: 'GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF' })).toThrow(/placeholder/);
  });
  it('rejects insecure endpoints and production API mocking', () => {
    expect(() => validateNetworkConfig({ ...completeMainnet, NEXT_PUBLIC_INDEXER_WS_URL: 'ws://indexer.example.com/ws' })).toThrow(/wss/);
    expect(() => validateNetworkConfig({ NEXT_PUBLIC_API_MOCKING: 'enabled' }, true)).toThrow(/API_MOCKING/);
  });
});
