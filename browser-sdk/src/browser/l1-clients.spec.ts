import { createPublicClient, createWalletClient, custom, EIP1193Provider, http } from 'viem';
import { mainnet, sepolia } from 'viem/chains';
import { describe, expect, it, vi } from 'vitest';

import { resolveL1Clients } from './l1-clients';

const ACCOUNT = '0x1234567890123456789012345678901234567890';

// Minimal EIP-1193 provider that records which RPC methods reach it.
const createProvider = (label: string) => {
  const request = vi.fn(async ({ method }: { method: string }) => {
    if (method === 'eth_requestAccounts' || method === 'eth_accounts') return [ACCOUNT];
    if (method === 'eth_chainId') return '0xaa36a7';
    throw new Error(`${label}: unexpected method ${method}`);
  });
  return { request } as unknown as EIP1193Provider & { request: typeof request };
};

describe('resolveL1Clients', () => {
  it('uses the injected wallet client instead of window.ethereum', async () => {
    const injected = createProvider('window.ethereum');
    const custodial = createProvider('walletconnect');
    const walletClient = createWalletClient({ chain: sepolia, transport: custom(custodial) });

    const resolved = resolveL1Clients({ environment: 'testnet', walletClient, injectedProvider: injected });

    expect(resolved.walletClient).toBe(walletClient);
    await expect(resolved.walletClient.requestAddresses()).resolves.toEqual([ACCOUNT]);
    expect(custodial.request).toHaveBeenCalled();
    expect(injected.request).not.toHaveBeenCalled();
  });

  it('uses the injected public client', () => {
    const publicClient = createPublicClient({ chain: mainnet, transport: http('http://127.0.0.1:1') });

    const resolved = resolveL1Clients({
      environment: 'mainnet',
      publicClient,
      injectedProvider: createProvider('window.ethereum'),
    });

    expect(resolved.publicClient).toBe(publicClient);
  });

  it('accepts an injected wallet client when no injected wallet exists', () => {
    const walletClient = createWalletClient({ chain: sepolia, transport: custom(createProvider('walletconnect')) });

    expect(resolveL1Clients({ environment: 'testnet', walletClient }).walletClient).toBe(walletClient);
  });

  it('explains how to fix a missing wallet instead of failing inside viem', () => {
    expect(() => resolveL1Clients({ environment: 'testnet' })).toThrow(
      'No wallet found: pass walletClient to IntMaxClient.init or install an injected wallet',
    );
  });

  it('rejects a public client on a chain that does not match the environment', () => {
    const publicClient = createPublicClient({ chain: mainnet, transport: http('http://127.0.0.1:1') });

    expect(() => resolveL1Clients({ environment: 'testnet', publicClient })).toThrow(
      "publicClient is on chain 1, but environment 'testnet' requires chain 11155111",
    );
  });

  it('falls back to window.ethereum and the environment chain when nothing is injected', async () => {
    const injected = createProvider('window.ethereum');

    const testnet = resolveL1Clients({ environment: 'testnet', injectedProvider: injected });
    const prod = resolveL1Clients({ environment: 'mainnet', injectedProvider: injected });

    expect(testnet.walletClient.chain?.id).toBe(sepolia.id);
    expect(testnet.publicClient.chain?.id).toBe(sepolia.id);
    expect(prod.walletClient.chain?.id).toBe(mainnet.id);
    expect(prod.publicClient.chain?.id).toBe(mainnet.id);
    await expect(testnet.walletClient.requestAddresses()).resolves.toEqual([ACCOUNT]);
    expect(injected.request.mock.calls.map(([args]) => args.method)).toContain('eth_requestAccounts');
  });

  it('keeps an injected wallet client when urls.rpc_url_l1 is also set', () => {
    const walletClient = createWalletClient({ chain: sepolia, transport: custom(createProvider('walletconnect')) });

    const resolved = resolveL1Clients({
      environment: 'testnet',
      urls: { rpc_url_l1: 'http://127.0.0.1:1' },
      walletClient,
    });

    expect(resolved.walletClient).toBe(walletClient);
    expect(resolved.publicClient.transport.url).toBe('http://127.0.0.1:1');
  });
});
