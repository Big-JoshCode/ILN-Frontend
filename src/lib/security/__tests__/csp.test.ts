import { describe, expect, it } from 'vitest';
import { buildConnectSrc } from '../csp';

describe('buildConnectSrc', () => {
  it('includes configured RPC, WSS indexer, and RUM origins', () => {
    const value = buildConnectSrc({ NEXT_PUBLIC_RPC_URL: 'https://rpc.example.com/path', NEXT_PUBLIC_INDEXER_WS_URL: 'wss://socket.example.com/ws', NEXT_PUBLIC_RUM_ENDPOINT: 'https://rum.example.com/collect' }, true);
    expect(value).toContain('https://rpc.example.com');
    expect(value).toContain('wss://socket.example.com');
    expect(value).toContain('https://rum.example.com');
  });
  it('filters insecure configured origins in production', () => {
    const value = buildConnectSrc({ NEXT_PUBLIC_RPC_URL: 'http://rpc.example.com', NEXT_PUBLIC_INDEXER_WS_URL: 'ws://localhost:8080/ws' }, true);
    expect(value).not.toContain('rpc.example.com');
    expect(value).not.toContain('localhost');
  });
  it('does not allow the server-only GitHub API from the browser', () => {
    expect(buildConnectSrc({}, false)).not.toContain('api.github.com');
  });
});
