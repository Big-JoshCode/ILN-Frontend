type CspEnvironment = Record<string, string | undefined>;

function endpointOrigin(value: string | undefined, kind: 'http' | 'ws', production: boolean): string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    const allowed = kind === 'http' ? ['http:', 'https:'] : ['ws:', 'wss:'];
    if (!allowed.includes(url.protocol) || (production && !['https:', 'wss:'].includes(url.protocol))) return null;
    return url.origin;
  } catch {
    return null;
  }
}

export function buildConnectSrc(source: CspEnvironment, production = false): string {
  const fixed = [
    "'self'", 'https://stellar.expert', 'https://horizon.stellar.org',
    'https://horizon-testnet.stellar.org', 'https://rpc-futurenet.stellar.org',
    'https://soroban-rpc.stellar.org', 'https://*.supabase.co',
  ];
  const configured = [
    endpointOrigin(source.NEXT_PUBLIC_RPC_URL, 'http', production),
    endpointOrigin(source.NEXT_PUBLIC_INDEXER_API_URL, 'http', production),
    endpointOrigin(source.NEXT_PUBLIC_INDEXER_WS_URL, 'ws', production),
    endpointOrigin(source.NEXT_PUBLIC_RUM_ENDPOINT, 'http', production),
  ].filter((origin): origin is string => Boolean(origin));
  return [...new Set([...fixed, ...configured])].join(' ');
}
