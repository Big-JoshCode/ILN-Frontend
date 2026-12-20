# WalletConnect integration design

Status: **not integrated**. The earlier stub connector was removed from
production code in #1464 because it could "connect" to any address without a
signature and returned unsigned transaction XDR from its signer.

## What production does today

- `src/lib/walletConnect.ts` exposes the wallet interface (`connectWalletConnect`,
  `signTransactionWithWalletConnect`, session accessors) and always reports
  unavailable.
- `WalletSelectionModal` keeps the WalletConnect option visible but disabled,
  with an explanation to use Freighter.
- A build-time guard (`src/lib/security/walletConnectGuard.ts`, called from
  `next.config.ts`) fails production or mainnet builds if
  `NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID` is set while no real adapter exists.
- The test-only mock lives in `src/test-utils/walletConnect.ts`
  (`setWalletConnectMock`) and is never imported by application code.

## Target integration (follow-up issue)

1. Add `@walletconnect/sign-client` and a real adapter implementing
   `WalletConnectAdapter` in `src/lib/walletConnect.ts`.
2. Request namespaces for Stellar:
   - `stellar:pubnet` (mainnet passphrase, `stellar_signXDR`)
   - `stellar:testnet` (testnet passphrase, `stellar_signXDR`)
   The namespace advertises only the methods and chains ILN uses.
3. Pairing:
   - Create a real session proposal with the relay project ID.
   - Render the real `wc:` pairing URI (`symKey` and `topic` come from the SDK,
     never a static placeholder).
   - Persist only the session topic and account after the wallet approves the
     proposal. Never accept a caller-supplied address.
4. Signing:
   - Implement `stellar_signXDR` through `signClient.request`.
   - Validate that the returned signed XDR differs from the input and is
     well-formed before returning it. Never return unsigned XDR.
   - Verify the session account matches the connected address.
5. Identity:
   - Only set the connected address after the wallet approves the session.
   - Do not call `getWalletRoles` or SEP-10 auth for unproven addresses.
6. Gate removal:
   - Add an adapter-presence flag in `src/lib/walletConnect.ts`, flip
     `REAL_WALLETCONNECT_ADAPTER_AVAILABLE` to true (and update the build guard)
     only when the adapter ships with unit and e2e coverage.
7. Tests:
   - Unit tests with a mocked `SignClient`.
   - E2E pairing and signing tests against a testnet session.
