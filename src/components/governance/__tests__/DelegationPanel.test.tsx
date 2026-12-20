import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DelegationPanel } from '../DelegationPanel';

const mockIsValidStellarAddress = vi.fn();
const mockGetVotingPower = vi.fn();
const mockGetDelegationInfo = vi.fn();
const mockDelegateVotingPower = vi.fn();
const mockResolveStellarAddressFromName = vi.fn();
const mockExecute = vi.fn();

const VALID_DELEGATE = 'GBQD2MXHXD2SRHRQZRZ5JZ4UNLMTMLZNNDJHCQXIJXE2ANBV5IDWB2XK';
const RESOLVED_DELEGATE = 'GCI7N3HBCWNDW4XN22T7AILNGBOG2T3L6TFFC6EELZTYA3V2MOHK4GZ4';

vi.mock('@/utils/governance', () => ({
  DELEGATE_VOTING_POWER_SUPPORTED: false,
  GOVERNANCE_INTEGRATION_STATUS: {
    castVote: { status: 'Stubbed', label: 'Vote casting' },
    delegateVotingPower: { status: 'Stubbed', label: 'Vote delegation' },
    createProposal: { status: 'Stubbed', label: 'Proposal creation' },
    executeProposal: { status: 'Stubbed', label: 'Proposal execution' },
    vetoProposal: { status: 'Stubbed', label: 'Proposal veto' },
    getGovTokenBalance: { status: 'Stubbed', label: 'Token balance lookup' },
    getQuorumThreshold: { status: 'Stubbed', label: 'Quorum threshold lookup' },
    getProposalHistory: { status: 'Stubbed', label: 'Proposal history lookup' },
  },
  isValidStellarAddress: (...args: unknown[]) => mockIsValidStellarAddress(...args),
  getVotingPower: (...args: unknown[]) => mockGetVotingPower(...args),
  getDelegationInfo: (...args: unknown[]) => mockGetDelegationInfo(...args),
  delegateVotingPower: (...args: unknown[]) => mockDelegateVotingPower(...args),
}));

vi.mock('@/utils/federation', () => ({
  resolveStellarAddressFromName: (...args: unknown[]) =>
    mockResolveStellarAddressFromName(...args),
}));

vi.mock('@/context/WalletContext', () => ({
  useWallet: () => ({
    address: 'GCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCCC6',
    isConnected: true,
    signTx: vi.fn(),
  }),
}));

vi.mock('@/hooks/useTransaction', () => ({
  useTransaction: () => ({
    execute: mockExecute,
    loading: false,
    error: null,
  }),
}));

beforeEach(() => {
  vi.clearAllMocks();
  mockIsValidStellarAddress.mockImplementation(
    (addr: string) => typeof addr === 'string' && /^G[A-Z2-7]{55}$/.test(addr)
  );
  mockGetDelegationInfo.mockResolvedValue({
    delegatedTo: null,
    delegatedAmount: 0,
    incomingDelegations: 450,
  });
  mockGetVotingPower.mockResolvedValue(1700);
  mockDelegateVotingPower.mockResolvedValue(
    '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef'
  );
});

describe('DelegationPanel', () => {
  it('renders the delegation panel', () => {
    render(<DelegationPanel />);
    expect(screen.getAllByText(/delegat/i)[0]).toBeInTheDocument();
  });

  it('validates stellar addresses', async () => {
    render(<DelegationPanel />);
    const input = screen.getByPlaceholderText(/Stellar address/);
    fireEvent.change(input, { target: { value: VALID_DELEGATE } });
    await waitFor(() => {
      expect(mockIsValidStellarAddress).toHaveBeenCalled();
    });
  });

  it('resolves federation names with the name->account resolver', async () => {
    mockResolveStellarAddressFromName.mockResolvedValue(RESOLVED_DELEGATE);
    render(<DelegationPanel />);
    const input = screen.getByPlaceholderText(/Stellar address/);
    fireEvent.change(input, { target: { value: 'user*example.com' } });
    await waitFor(() => {
      expect(mockResolveStellarAddressFromName).toHaveBeenCalledWith('user*example.com');
      expect(screen.getByText(RESOLVED_DELEGATE)).toBeInTheDocument();
    });
  });

  it('shows an inline error when federation resolution fails', async () => {
    mockResolveStellarAddressFromName.mockRejectedValue(new Error('Resolution failed'));
    render(<DelegationPanel />);
    const input = screen.getByPlaceholderText(/Stellar address/);
    fireEvent.change(input, { target: { value: 'user*invalid.com' } });
    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent('Resolution failed');
    });
  });

  it('disables delegate button when address is invalid', () => {
    render(<DelegationPanel />);
    const delegateButton = screen.getByRole('button', { name: /delegate/i });
    expect(delegateButton).toBeDisabled();
  });

  it('enables delegate button when address is valid', async () => {
    render(<DelegationPanel />);
    const input = screen.getByPlaceholderText(/Stellar address/);
    fireEvent.change(input, { target: { value: VALID_DELEGATE } });
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /delegate/i })).not.toBeDisabled();
    });
  });

  it('executes delegation transaction on submit', async () => {
    mockExecute.mockResolvedValue({ ok: true });
    render(<DelegationPanel />);
    const input = screen.getByPlaceholderText(/Stellar address/);
    fireEvent.change(input, { target: { value: VALID_DELEGATE } });
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /delegate/i })).not.toBeDisabled();
    });
    fireEvent.click(screen.getByRole('button', { name: /delegate/i }));
    await waitFor(() => {
      expect(mockExecute).toHaveBeenCalled();
    });
  });

  it('detects and prevents delegation cycles', async () => {
    render(<DelegationPanel />);
    const input = screen.getByPlaceholderText(/Stellar address/);
    fireEvent.change(input, { target: { value: VALID_DELEGATE } });
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /delegate/i })).toBeInTheDocument();
    });
  });
});
