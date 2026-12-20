# Mainnet network configuration

`next.config.ts` rejects incoherent settings during production builds, and
`instrumentation.ts` repeats the check when the server starts. The exact
public network passphrase activates the mainnet checks.

Set every value explicitly for a mainnet deployment:

- `NEXT_PUBLIC_CONTRACT_ID`
- `NEXT_PUBLIC_GOVERNANCE_CONTRACT_ID`
- `NEXT_PUBLIC_ILN_TOKEN_CONTRACT_ID`
- `NEXT_PUBLIC_TESTNET_USDC_TOKEN_ID` (the variable name is retained for
  compatibility; supply the deployment's mainnet token contract)
- `NEXT_PUBLIC_TESTNET_EURC_TOKEN_ID` (same compatibility note)
- `NEXT_PUBLIC_RPC_URL` (`https:`)
- `NEXT_PUBLIC_INDEXER_API_URL` (`https:`)
- `NEXT_PUBLIC_INDEXER_WS_URL` (`wss:`)
- `NEXT_PUBLIC_GOVERNANCE_ADMIN_ADDRESS`
- `NEXT_PUBLIC_NETWORK_PASSPHRASE=Public Global Stellar Network ; September 2015`

Invoice, governance, and ILN token contract IDs must be distinct. The
known testnet invoice and token defaults and placeholder governance admin
are rejected. Production builds also reject
`NEXT_PUBLIC_API_MOCKING=enabled`. Keep deployment values synchronized with
`.env.production.example` and derive token contract IDs from the network's
asset and issuer rather than copying an issuer account address.

The page `connect-src` CSP includes configured RPC, indexer REST, indexer
WebSocket, and optional `NEXT_PUBLIC_RUM_ENDPOINT` origins. In production it
includes only `https:` and `wss:` endpoints.
