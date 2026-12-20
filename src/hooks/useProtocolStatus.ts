'use client';

import { useQuery } from '@tanstack/react-query';
import { getProtocolStatus, type ProtocolStatus } from '@/utils/soroban';
import { protocolKeys, QUERY_TIMINGS } from './queries/keys';

/**
 * Polls the contract's `get_protocol_status()` view periodically to detect
 * whether the protocol is paused. The banner component uses this to
 * automatically surface a maintenance notice without a manual deploy.
 *
 * If the status cannot be read, the fetcher returns `{ state: 'unknown', paused: true }`
 * (fail closed) rather than reporting the protocol as active.
 */
export function useProtocolStatus() {
  return useQuery<ProtocolStatus>({
    queryKey: protocolKeys.status,
    queryFn: getProtocolStatus,
    refetchInterval: 30_000,
    ...QUERY_TIMINGS.protocolStatus,
  });
}
