import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { IntMaxNodeClient } from './index';
import { TokenType } from '../shared';

// The build rewrites ./mainnet and ./testnet to the copied WASM (rollup.config.mjs); point them at
// the committed node WASM for tests.
vi.mock('./mainnet', async () => await import('../wasm/node/mainnet'));
vi.mock('./testnet', async () => await import('../wasm/node/testnet'));

// Only the withdrawal server lookup is replaced; the rest of the WASM module is real.
const { getWithdrawalInfo } = vi.hoisted(() => ({ getWithdrawalInfo: vi.fn() }));
vi.mock('../wasm/node/testnet', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../wasm/node/testnet')>()),
  get_withdrawal_info: getWithdrawalInfo,
}));

// Real IntMaxNodeClient and real viem clients. msw answers every Ethereum JSON-RPC request with an
// error and records which host it was sent to; nothing reaches a real node.
const TEST_ETH_KEY = ('0x' + '11'.repeat(32)) as `0x${string}`; // fixed test key, never funded
const CONFIGURED_RPC = 'https://l1-configured.example.com/';
const UPDATED_RPC = 'https://l1-updated.example.com/';

const rpcCalls: { host: string; method: string }[] = [];
const server = setupServer(
  http.get('*/token-maps/list', () => HttpResponse.json({ items: [], nextCursor: null })),
  http.post('*', async ({ request }) => {
    const body = (await request.json()) as { id: number; method: string };
    rpcCalls.push({ host: new URL(request.url).host, method: body.method });
    return HttpResponse.json({ jsonrpc: '2.0', id: body.id, error: { code: -32000, message: 'stubbed' } });
  }),
);

const newClient = () =>
  new IntMaxNodeClient({ environment: 'testnet', eth_private_key: TEST_ETH_KEY, l1_rpc_url: CONFIGURED_RPC });

// ERC-20 not in the INTMAX token list, so deposit() reads its metadata from L1.
const unlistedToken = {
  tokenType: TokenType.ERC20,
  contractAddress: '0x00000000000000000000000000000000000000aa',
  tokenIndex: 0,
  decimals: 18,
  price: 0,
};

describe('server SDK L1 reads use the configured RPC', () => {
  beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
  beforeEach(() => {
    rpcCalls.length = 0;
    getWithdrawalInfo.mockReset();
  });
  afterEach(() => server.resetHandlers());
  afterAll(() => server.close());

  it('reads ERC-20 metadata for a deposit through l1_rpc_url', async () => {
    const client = newClient();

    await expect(
      client.deposit({ token: unlistedToken, amount: 1, address: '0x0', isMining: false } as never),
    ).rejects.toThrow('Token not found');

    expect(rpcCalls).toEqual([{ host: 'l1-configured.example.com', method: 'eth_call' }]);
  });

  it('checks claimable withdrawals through l1_rpc_url', async () => {
    getWithdrawalInfo.mockResolvedValue({
      info: [
        {
          status: 'need_claim',
          contract_withdrawal: {
            recipient: '0x0000000000000000000000000000000000000001',
            nullifier: '0x' + '22'.repeat(32),
            amount: '1',
            token_index: 0,
          },
        },
      ],
      cursor_response: { has_more: false, next_cursor: undefined, total_count: 1 },
    });
    const client = newClient();

    const { withdrawals } = await client.fetchWithdrawals();

    expect(getWithdrawalInfo).toHaveBeenCalledOnce();
    expect(rpcCalls).toEqual([{ host: 'l1-configured.example.com', method: 'eth_call' }]);
    // The stubbed RPC fails the claimable check, so nothing is reported as claimable.
    expect(withdrawals.need_claim).toEqual([]);
  });

  it('follows updatePublicClientRpc for both reads', async () => {
    getWithdrawalInfo.mockResolvedValue({
      info: [
        {
          status: 'need_claim',
          contract_withdrawal: {
            recipient: '0x0000000000000000000000000000000000000001',
            nullifier: '0x' + '33'.repeat(32),
            amount: '1',
            token_index: 0,
          },
        },
      ],
      cursor_response: { has_more: false, next_cursor: undefined, total_count: 1 },
    });
    const client = newClient();
    client.updatePublicClientRpc(UPDATED_RPC);

    await expect(
      client.deposit({ token: unlistedToken, amount: 1, address: '0x0', isMining: false } as never),
    ).rejects.toThrow('Token not found');
    await client.fetchWithdrawals();

    expect(rpcCalls).toEqual([
      { host: 'l1-updated.example.com', method: 'eth_call' },
      { host: 'l1-updated.example.com', method: 'eth_call' },
    ]);
  });
});
