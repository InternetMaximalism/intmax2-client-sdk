import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { createConsola } from 'consola';
import { HttpResponse, http as mswHttp } from 'msw';
import { setupServer } from 'msw/node';
import { createPublicClient, createWalletClient, custom, EIP1193Provider } from 'viem';
import { sepolia } from 'viem/chains';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { IntMaxClient } from './index';
import { TokenFetcher } from '../shared/shared/token-fetcher';

// Exercises the real IntMaxClient (real testnet WASM, real viem) with stubbed RPC and HTTP, so the
// wiring of injected clients through init, the constructor and login is covered end to end.

const ACCOUNT = '0x1234567890123456789012345678901234567890';
const SIGNATURE = `0x${'ab'.repeat(65)}`;
const testnetWasm = readFileSync(resolve(__dirname, '../wasm/browser/testnet/intmax2_wasm_lib_bg.wasm'));

const vaultCalls: string[] = [];
const server = setupServer(
  mswHttp.get('*/intmax2_wasm_lib_bg.wasm', () => HttpResponse.arrayBuffer(new Uint8Array(testnetWasm).buffer)),
  mswHttp.get('*/token-maps/list', () => HttpResponse.json({ items: [], nextCursor: null })),
  mswHttp.post('*/challenge', () => {
    vaultCalls.push('challenge');
    return HttpResponse.json({ message: 'challenge: abc123' });
  }),
  // Stop login here: the steps under test (account access and signing) have all run by this point.
  mswHttp.post('*/wallet/hashed-network-message', () => {
    vaultCalls.push('hashed-network-message');
    return HttpResponse.json({ message: 'stop' }, { status: 500 });
  }),
  // login() calls logout() without awaiting it when signature verification fails.
  mswHttp.post('*/wallet/logout', () => HttpResponse.json({})),
);

const createProvider = (signature: () => string) => {
  const request = vi.fn(async ({ method }: { method: string }) => {
    if (method === 'eth_requestAccounts' || method === 'eth_accounts') return [ACCOUNT];
    if (method === 'eth_chainId') return '0xaa36a7';
    if (method === 'personal_sign') return signature();
    throw new Error(`unexpected method ${method}`);
  });
  return { request } as unknown as EIP1193Provider & { request: typeof request };
};

const methodsOf = (provider: { request: ReturnType<typeof vi.fn> }) =>
  provider.request.mock.calls.map(([args]) => (args as { method: string }).method);

describe('IntMaxClient with injected viem clients', () => {
  beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
  afterEach(() => {
    vaultCalls.length = 0;
    delete (window as { ethereum?: unknown }).ethereum;
    server.resetHandlers();
  });
  afterAll(() => server.close());

  it('initializes and logs in through the injected wallet when window.ethereum is absent', async () => {
    expect((window as { ethereum?: unknown }).ethereum).toBeUndefined();
    const provider = createProvider(() => SIGNATURE);
    const walletClient = createWalletClient({ chain: sepolia, transport: custom(provider) });

    const client = await IntMaxClient.init({ environment: 'testnet', walletClient });
    await expect(client.login()).rejects.toThrow();

    // network message, challenge, then the determinism re-sign because the provider type is unknown
    expect(methodsOf(provider).filter((m) => m === 'personal_sign')).toHaveLength(3);
    expect(methodsOf(provider)).toContain('eth_requestAccounts');
    expect(vaultCalls).toEqual(['challenge', 'hashed-network-message']);
  });

  it('does not trust window.ethereum wallet detection for a different injected wallet', async () => {
    const metamask = createProvider(() => SIGNATURE);
    (window as { ethereum?: unknown }).ethereum = { ...metamask, isMetaMask: true, _metamask: {} };
    const walletconnect = createProvider(() => SIGNATURE);
    const walletClient = createWalletClient({ chain: sepolia, transport: custom(walletconnect) });

    const client = await IntMaxClient.init({ environment: 'testnet', walletClient });
    await expect(client.login()).rejects.toThrow();

    expect(methodsOf(walletconnect).filter((m) => m === 'personal_sign')).toHaveLength(3);
    expect(metamask.request).not.toHaveBeenCalled();
  });

  it('rejects an injected wallet whose signatures are not deterministic', async () => {
    let n = 0;
    const provider = createProvider(() => `0x${(n++).toString(16).padStart(130, '0')}`);
    const walletClient = createWalletClient({ chain: sepolia, transport: custom(provider) });

    const client = await IntMaxClient.init({ environment: 'testnet', walletClient });

    await expect(client.login()).rejects.toThrow(
      'Signature verification failed. You are using an unsupported wallet provider.',
    );
    expect(vaultCalls).toEqual(['challenge']);
  });

  it('keeps using window.ethereum, without the re-sign, for a detected wallet when nothing is injected', async () => {
    const provider = createProvider(() => SIGNATURE);
    (window as { ethereum?: unknown }).ethereum = { ...provider, isMetaMask: true, _metamask: {} };

    const client = await IntMaxClient.init({ environment: 'testnet' });
    await expect(client.login()).rejects.toThrow();

    expect(methodsOf(provider).filter((m) => m === 'personal_sign')).toHaveLength(2);
    expect(vaultCalls).toEqual(['challenge', 'hashed-network-message']);
  });

  it('fails init with an explicit error when there is no wallet at all', async () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});

    await expect(IntMaxClient.init({ environment: 'testnet' })).rejects.toThrow();
    expect(consoleError).toHaveBeenCalledWith(
      expect.objectContaining({
        message: 'No wallet found: pass walletClient to IntMaxClient.init or install an injected wallet',
      }),
    );
    consoleError.mockRestore();
  });

  it('routes token contract reads through the injected public client', async () => {
    const rpc = vi.fn(async ({ method }: { method: string }) => {
      throw new Error(`stub rpc: ${method}`);
    });
    const publicClient = createPublicClient({
      chain: sepolia,
      transport: custom({ request: rpc } as unknown as EIP1193Provider, { retryCount: 0 }),
    });
    const fetcher = new TokenFetcher('testnet', createConsola({ level: -999 }), publicClient);

    await expect(fetcher.getTokenChainInfo('0x0000000000000000000000000000000000000001')).rejects.toThrow();
    expect(rpc.mock.calls.map(([args]) => args.method)).toContain('eth_call');
  });
});
