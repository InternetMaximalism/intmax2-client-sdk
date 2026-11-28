import {
  createPublicClient,
  createWalletClient,
  custom,
  EIP1193Provider,
  http,
  PublicClient,
  WalletClient,
} from 'viem';
import { mainnet, sepolia } from 'viem/chains';

import type { IntMaxEnvironment, UrlConfig } from '../shared/types';

interface ResolveL1ClientsParams {
  environment: IntMaxEnvironment;
  urls?: UrlConfig;
  walletClient?: WalletClient;
  publicClient?: PublicClient;
  injectedProvider?: EIP1193Provider;
}

export const resolveL1Clients = ({
  environment,
  urls,
  walletClient,
  publicClient,
  injectedProvider,
}: ResolveL1ClientsParams): { walletClient: WalletClient; publicClient: PublicClient } => {
  const chain = environment === 'mainnet' ? mainnet : sepolia;

  // Contract addresses are fixed per environment. Writes pass the client's chain to viem as the expected
  // chain, so a client built for another chain would send there; without a chain, writes and multicall fail.
  for (const [name, client] of [
    ['walletClient', walletClient],
    ['publicClient', publicClient],
  ] as const) {
    if (client && client.chain?.id !== chain.id) {
      throw new Error(
        `${name} must be created with chain ${chain.id} for environment '${environment}' (got ${client.chain?.id ?? 'no chain'})`,
      );
    }
  }

  if (!walletClient && !urls?.rpc_url_l1 && !injectedProvider) {
    throw new Error('No wallet found: pass walletClient to IntMaxClient.init or install an injected wallet');
  }

  return {
    walletClient:
      walletClient ??
      createWalletClient({
        chain,
        transport: urls?.rpc_url_l1 ? http(urls.rpc_url_l1) : custom(injectedProvider as EIP1193Provider),
      }),
    publicClient:
      publicClient ??
      createPublicClient({
        chain,
        transport: urls?.rpc_url_l1 ? http(urls.rpc_url_l1) : http(),
      }),
  };
};
