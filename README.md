# INTMAX2-CLIENT-SDK

This SDK is a client library for the INTMAX API. It is designed to help you integrate INTMAX services into your applications.

For detailed interface specifications and usage instructions, please refer to the documentation below:

- [INTMAX Client SDK Docs (API Reference)](https://docs.network.intmax.io/developers-hub/intmax-client-sdk/api-reference)
- [Integration Guide](https://docs.network.intmax.io/developers-hub/intmax-client-sdk/integration-guide)
- [Examples on GitHub](./examples)

Use these resources to quickly get started with building, integrating, and testing INTMAX-powered applications.

## Installation for browser

```bash
npm install intmax2-client-sdk
```

or

```bash
yarn add intmax2-client-sdk
```

or

```bash
pnpm install intmax2-client-sdk
```

## Installation for Node.js

```bash
npm install intmax2-server-sdk
```

or

```bash
yarn add intmax2-server-sdk
```

or

```bash
pnpm install intmax2-server-sdk
```

## Interface

```ts
export interface INTMAXClient {
  // properties
  isLoggedIn: boolean;
  address: string;
  tokenBalances: TokenBalance[] | undefined;

  // account
  login: () => Promise<LoginResponse>;
  logout: () => Promise<void>;
  getPrivateKey: () => Promise<string | undefined>;
  signMessage: (message: string) => Promise<SignMessageResponse>;
  verifySignature: (
    signature: SignMessageResponse,
    message: string | Uint8Array
  ) => Promise<boolean>;
  sync: () => Promise<void>;
  updatePublicClientRpc: (url: string) => void;

  // token
  getTokensList: () => Promise<Token[]>;
  fetchTokenBalances: () => Promise<TokenBalancesResponse>;
  getPaginatedTokens: (params: {
    tokenIndexes?: number[];
    perPage?: number;
    cursor?: string;
  }) => Promise<PaginatedResponse<Token>>;

  // transaction
  fetchTransactions: (params?: FetchTransactionsRequest) => Promise<FetchTransactionsResponse>;
  broadcastTransaction: (
    rawTransfers: BroadcastTransactionRequest[],
    isWithdrawal?: boolean,
  ) => Promise<BroadcastTransactionResponse>;
  waitForTransactionConfirmation: (
    params: WaitForTransactionConfirmationRequest,
  ) => Promise<WaitForTransactionConfirmationResponse>;

  //receiveTxs
  fetchTransfers: (params?: FetchTransactionsRequest) => Promise<FetchTransactionsResponse>;

  // deposit
  estimateDepositGas: (params: PrepareEstimateDepositTransactionRequest) => Promise<bigint>;
  deposit: (params: PrepareDepositTransactionRequest) => Promise<PrepareDepositTransactionResponse>;
  fetchDeposits: (params?: FetchTransactionsRequest) => Promise<FetchTransactionsResponse>;

  // withdrawal
  fetchWithdrawals: (
    params?: FetchWithdrawalsRequest
  ) => Promise<FetchWithdrawalsResponse>;
  withdraw: (params: WithdrawRequest) => Promise<WithdrawalResponse>;
  claimWithdrawal: (
    params: ContractWithdrawal[]
  ) => Promise<ClaimWithdrawalTransactionResponse>;

  // Fees
  getTransferFee: () => Promise<FeeResponse>;
  getWithdrawalFee: (token: Token) => Promise<FeeResponse>;
}
```

## Usage for browser

### Initialization

`IntMaxClient` is a core component of the INTMAX SDK that provides seamless interaction with the INTMAX network.

```ts
import { IntMaxClient } from "intmax2-client-sdk";

const intMaxClient = IntMaxClient.init({ environment: "mainnet" });
```

To use the private ZKP server hosted at `http://localhost:9001`, you can use the following code:

```ts
import { IntMaxClient } from "intmax2-client-sdk";

const intMaxClient = IntMaxClient.init({
  environment: "mainnet",
  urls: {
    balance_prover_url: "http://localhost:9001",
    use_private_zkp_server: false, // When using the balance prover locally on localhost, set `use_private_zkp_server` to false.
  },
});
```

To set up a local Balance Prover instance, please see [Tips: How to Run a Local Balance Prover](./README.md#tips-how-to-run-a-local-balance-prover)

By default the SDK signs with the injected wallet at `window.ethereum`. To use another wallet (WalletConnect, wagmi, a custodial signer) or your own RPC, pass viem clients:

```ts
import { createPublicClient, createWalletClient, custom, http } from "viem";
import { sepolia } from "viem/chains";
import { IntMaxClient } from "intmax2-client-sdk";

const walletClient = createWalletClient({ chain: sepolia, transport: custom(eip1193Provider) });
const publicClient = createPublicClient({ chain: sepolia, transport: http("https://your-sepolia-rpc") });

const intMaxClient = await IntMaxClient.init({
  environment: "testnet",
  walletClient,
  publicClient,
});
```

Both are optional. Each one must be created with the chain for `environment` (Ethereum mainnet for `mainnet`, Sepolia otherwise), or `init` throws; with wagmi, pass it explicitly, for example `getWalletClient(config, { chainId: sepolia.id })`. With a custom `walletClient`, `login()` asks for one extra signature to check that the wallet signs deterministically.

`publicClient` is used for the L1 reads made in JavaScript: deposits, token details and withdrawal checks. The WASM's own L1 reads during sync and deposit checks use `urls.rpc_url_l1`, or the environment default when that is unset. To keep all L1 reads on your RPC, also set `urls.rpc_url_l1` and pass a `walletClient`. Without an injected `walletClient`, `urls.rpc_url_l1` replaces `window.ethereum` for signing as well.

### Login to INTMAX Network

Here is an example of logging in to INTMAX. Users need to login once before using the SDK functions.
You should sign two message, they will be appeared in the popup window automatically:

1. Sign the message confirm your ETH wallet address.
2. Sign the message with challenge string.

```ts
await intMaxClient.login();
```

### Retrieve Balance

This example retrieves the balances of the generated INTMAX account.

```ts
const { balances } = await intMaxClient.fetchTokenBalances();
```

### Logout

```ts
await intMaxClient.logout();
```

## Usage for Node.js

### Initialization

`IntMaxNodeClient` is a core component of the INTMAX SDK that provides seamless interaction with the INTMAX network.

To initialize the client, you need to provide the Ethereum private key (`eth_private_key`) and the Layer 1 RPC URL (`l1_rpc_url`). These are required to sign transactions and connect to the Ethereum network.

```ts
import { IntMaxNodeClient } from "intmax2-server-sdk";

const intMaxClient = new IntMaxNodeClient({
  environment: "testnet",
  eth_private_key: process.env.ETH_PRIVATE_KEY,
  l1_rpc_url: process.env.L1_RPC_URL,
});
```

To use the private ZKP server hosted at `http://localhost:9001`, you can use the following code:

```ts
import { IntMaxNodeClient } from "intmax2-server-sdk";

const intMaxClient = new IntMaxNodeClient({
  environment: "testnet",
  eth_private_key: process.env.ETH_PRIVATE_KEY,
  l1_rpc_url: process.env.L1_RPC_URL,
  urls: {
    balance_prover_url: "http://localhost:9001",
    use_private_zkp_server: false, // When using the balance prover locally on localhost, set `use_private_zkp_server` to false.
  },
});
```

To set up a local Balance Prover instance, please see [Tips: How to Run a Local Balance Prover](./README.md#tips-how-to-run-a-local-balance-prover)

The SDK includes a built-in logging system that helps developers monitor and debug client behavior.
You can configure the verbosity of logs using the `loggerLevel` option when initializing `IntMaxNodeClient`.

```ts
const intMaxClient = new IntMaxNodeClient({
  environment: "testnet",
  eth_private_key: process.env.ETH_PRIVATE_KEY,
  l1_rpc_url: process.env.L1_RPC_URL,
  loggerLevel: "warn", // Set the desired log level here
});
```

Available `loggerLevel` options:
- `none` (default): No logs will be output.
- `error`: Only error logs will be output.
- `warn`: Error and warning logs will be output.
- `info`: All logs will be output.

### Login to INTMAX Network & Retrieve Balance

Here is an example of logging in to INTMAX and retrieving balances. Users need to retrieve their balances once before using the SDK functions.

```ts
await intMaxClient.login();
const { balances } = await intMaxClient.fetchTokenBalances();
```

### Logout

Logout is not required when using the Server SDK, as it does not maintain any user session or authentication state.

## Usage for both

### Retrieve INTMAX Account Address & Private Key

This example retrieves the address and private key of the generated INTMAX account.

```ts
const address = intMaxClient.address; // Your INTMAX address
const privateKey = intMaxClient.getPrivateKey(); // INTMAX private key. Here you should sign message.
```

### Update L1 RPC URL

You can customize the RPC URL of the Ethereum (Sepolia) network used when executing a deposit transaction.

```ts
const newL1RpcUrl = "https://new-rpc-url.com";
intMaxClient.updateL1RpcUrl(newL1RpcUrl);
```

### Sign & Verify signature

```ts
const message = "Hello, World!";
const signature = await intMaxClient.signMessage(message);

const isVerified = await intMaxClient.verifySignature(signature, message);
console.log(isVerified); // true

const isFakeMessageVerify = await intMaxClient.verifySignature(
  signature,
  "Another message"
);
console.log(isFakeMessageVerify); // false
```

### List Available Tokens & Retrieve Information for a Specific Token

Shows how to get the list of tokens supported by the network.

```ts
const tokens = await intMaxClient.getTokensList();
console.log("Available tokens:", tokens);

const nativeToken = tokens.find(
  (t) =>
    t.contractAddress.toLowerCase() ===
    "0x0000000000000000000000000000000000000000"
);

// or use can use tokenIndex
const nativeToken = tokens.find((token) => token.tokenIndex === 0);
```

### Fetch Transaction History

Retrieves deposits, transfers, transactions, withdrawals in parallel:

- fetchDeposits - Retrieves deposits received by the wallet
- fetchTransfers - Retrieves transfers received by the wallet
- fetchTransactions - Retrieves transactions sent from the wallet
- fetchWithdrawals - Retrieves withdrawal requests made by the wallet

All returned data is sorted in descending chronological order (newest first).

**Note on Batch Size Limits:**

When fetching transaction history, the SDK internally uses pagination with a maximum batch size limit of **64 items per request**. The SDK automatically handles pagination to retrieve all available records, so you don't need to worry about this limit when using the high-level APIs like `fetchDeposits()`, `fetchTransfers()`, or `fetchTransactions()`.

Specifying a value greater than 64 will result in an error: `Limit exceeds max batch size`.

```ts
const [receivedDeposits, receivedTransfers, sentTxs, requestedWithdrawals] =
  await Promise.all([
    client.fetchDeposits(),
    client.fetchTransfers(),
    client.fetchTransactions(),
    client.fetchWithdrawals(),
  ]);

console.log("Received Deposits:", receivedDeposits);
console.log("Received Transfers:", receivedTransfers);
console.log("Sent Transfers:", sentTxs);
console.log("Requested Withdrawals:", requestedWithdrawals.withdrawals);
```

### Deposit Native Token (ETH)

```ts
const tokens = await intMaxClient.getTokensList(); // Get list of the tokens
let token = tokens.find((token) => token.tokenIndex === 0); // Find token by symbol

if (token) {
  token = {
    ...token,
    tokenType: TokenType.NATIVE,
  };
}

const depositParams = {
  amount: 0.000001, // 0.000001 ETH
  token,
  address:
    "T6ubiG36LmNce6uzcJU3h5JR5FWa72jBBLUGmEPx5VXcFtvXnBB3bqice6uzcJU3h5JR5FWa72jBBLUGmEPx5VXcB3prnCZ", // recipient INTMAX address
};

// Dry-run gas estimation
const gas = await intMaxClient.estimateDepositGas({
  ...depositParams,
  isGasEstimation: true,
});
console.log("Estimated gas:", gas);

// Execute the deposit
const depositResult = await intMaxClient.deposit(depositParams);
console.log("Deposit result:", depositResult);
console.log("Transaction Hash:", depositResult.txHash);
```

The final txHash obtained can be searched on [SepoliaScan](https://sepolia.etherscan.io/).

### Deposit ERC20

```ts
const contractAddress = "0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48"; // ERC20 address
const tokens = await intMaxClient.getTokensList(); // Get list of the tokens
let token = tokens.find((token) => token.contractAddress === contractAddress); // Find token by symbol

if (!token) {
  token = {
    decimals: 6, // Decimals of the token
    tokenType: TokenType.ERC20,
    contractAddress, // Your Token address if not exist on token list
  };
} else {
  token = {
    ...token,
    tokenType: TokenType.ERC20,
  };
}

const depositParams = {
  amount: 0.000001, // 0.000001 USDC
  token,
  address:
    "T6ubiG36LmNce6uzcJU3h5JR5FWa72jBBLUGmEPx5VXcFtvXnBB3bqice6uzcJU3h5JR5FWa72jBBLUGmEPx5VXcB3prnCZ", // recipient INTMAX address
};

// Dry-run gas estimation
const gas = await intMaxClient.estimateDepositGas({
  ...depositParams,
  isGasEstimation: true,
});

// Execute the deposit
const depositResult = await intMaxClient.deposit(depositParams);
console.log("Deposit result:", depositResult);
console.log("Transaction Hash:", depositResult.txHash);
```

### Deposit ERC721 / ERC1155

```ts
const token = {
  tokenIndex: 1, // NFT id in contract
  tokenType: TokenType.ERC721, // or TokenType.ERC1155
  contractAddress: "0x....", // Your Token address if not exist on token list
};

const depositParams = {
  amount: 1, // Amount of the token for erc721 should be 1, for erc1155 can be more than 1
  token,
  address:
    "T6ubiG36LmNce6uzcJU3h5JR5FWa72jBBLUGmEPx5VXcFtvXnBB3bqice6uzcJU3h5JR5FWa72jBBLUGmEPx5VXcB3prnCZ", // recipient INTMAX address
};

// Estimate gas if need to show for user
const gas = await intMaxClient.estimateDepositGas({
  ...depositParams,
  isGasEstimation: true,
});

// Deposit
const depositResult = await intMaxClient.deposit(depositParams);
console.log("Deposit result:", depositResult);
console.log("Transaction Hash:", depositResult.txHash);
```

### The `sync` Function

```ts
await intMaxClient.sync();
```

The `sync` function keeps your balance information up to date with the INTMAX network.

* **Without calling `sync`:**
  Your balance will still be updated automatically before the next transfer or withdrawal, but this automatic update may take extra time.

* **By calling `sync` in advance:**
  Your balance is already updated, so transfers and withdrawals can start faster.

* **After a transfer:**
  Running `sync` ensures your balance reflects the completed transaction, making your next transfer smoother.

**Important:**

* ⚠️ Always run `sync` **before and after** transfers or withdrawals for the best experience.
* ⚠️ Do not run multiple `sync` calls at the same time — one of them will fail.

### Wait for Transaction Confirmation

```ts
const transferConfirmation = await intMaxClient.waitForTransactionConfirmation({ txTreeRoot });
```

The `waitForTransactionConfirmation` function is used to verify whether a transfer has been fully finalized after execution.
On the INTMAX network, transactions are submitted to nodes using the `broadcastTransaction` function (described below) and then processed.

The success response of `broadcastTransaction` alone does not guarantee on-chain finalization.
Therefore, the `waitForTransactionConfirmation` function provides a reliable way to track the transaction until its status becomes either `success` or `failed`.

**Important:**

* ⚠️ It is important to call `waitForTransactionConfirmation` after executing a transfer transaction.

**NOTE**: This function can also be used with the `txTreeRoot` of the `withdraw` function. However, since the transaction is already reflected on-chain once the `withdraw` function has finished executing, there is no need to use this function to wait any further.

### Transfer (Broadcast Transaction)

```ts
await intMaxClient.sync(); // synchronize balance

// You can change filtration by tokenIndex or tokenAddress
const token = balances.find((b) => b.token.tokenIndex === 0).token;

const transferResult = await intMaxClient.broadcastTransaction([
  {
    address: "T6ubiG36LmNce6uzcJU3h5JR5FWa72jBBLUGmEPx5VXcFtvXnBB3bqice6uzcJU3h5JR5FWa72jBBLUGmEPx5VXcB3prnCZ", // Your INTMAX address
    token,
    amount: 0.000001, // 0.000001 ETH
  }
]);
console.log("Transfer result:", transferResult);

// Wait for transfer confirmation
const transferConfirmation = await intMaxClient.waitForTransactionConfirmation(transferResult);
console.log('Transfer confirmation result:', transferConfirmation);

await intMaxClient.sync(); // synchronize balance
```

### Withdraw

```ts
await intMaxClient.sync(); // synchronize balance

// You can change filtration by tokenIndex or tokenAddress
const token = balances.find((b) => b.token.tokenIndex === 0).token;

// Withdraw
const withdrawalResult = await intMaxClient.withdraw({
  address: "0xf9c78dAE01Af727E2F6Db9155B942D8ab631df4B", // Your Ethereum address
  token,
  amount: 0.000001, // Amount of the token, for erc721 should be 1, for erc1155 can be more than 1
});
console.log("Withdrawal result:", withdrawalResult);

await intMaxClient.sync(); // synchronize balance
```

It is recommended to run the sync function before executing a transfer or withdrawal.
This is because synchronizing your balance with the latest state may take some time.

By running the sync function after completing a transfer, you ensure that your balance is up to date, making subsequent transfers smoother and more reliable.

### Claim withdrawals

```ts
const withdrawals = await intMaxClient.fetchWithdrawals();
const claim = await intMaxClient.claimWithdrawal(withdrawals.needClaim); // Claim response (should be add additional check for receiver address you can claim withdrawals only for your address)
console.log("Claim result:", claim);
```

## Tips: How to Run a Local Balance Prover

You can set up a local Balance Prover instance and send requests to it.

### 1. Clone the Repository

Clone the `intmax2` repository (branch `dev`) from GitHub to your local environment.

```bash
git clone git@github.com:InternetMaximalism/intmax2.git -b dev
```

### 2. Navigate to the Balance Prover Directory

Move into the `balance-prover` directory within the cloned repository.

```bash
cd intmax2/balance-prover
```

### 3. Prepare Environment Configuration

Create an environment configuration file `.env` based on the provided `.example.env` template.

```bash
cp -n .example.env .env
```

### 4. Start the Balance Prover

Run the Balance Prover in release mode (`-r`) using Cargo.

```bash
cargo run -r
```

## Benchmark

The approximate execution time for each function is as follows.
Please note that the duration may increase further when the network is congested.

## Mainnet

| Operation                          | Time (s) |
|------------------------------------|----------|
| broadcastTransaction (before sync) | 164      |
| broadcastTransaction (after sync)  | 23       |
| waitForTransactionConfirmation (after transfer) | 50 |
| withdraw (before sync)             | 302      |
| withdraw (after sync)              | 187      |
| sync (after transfer)              | 139      |

## Testnet

| Operation                          | Time (s) |
|------------------------------------|----------|
| broadcastTransaction (before sync) | 256      |
| broadcastTransaction (after sync)  | 52       |
| waitForTransactionConfirmation (after transfer) | 50 |
| withdraw (before sync)             | 472      |
| withdraw (after sync)              | 257      |
| sync (after transfer)              | 216      |
