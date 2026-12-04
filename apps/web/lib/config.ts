export const TESTNET = {
  rpcUrl: "https://soroban-testnet.stellar.org:443",
  networkPassphrase: "Test SDF Network ; September 2015",
  contractId: "CD5JRB4WKI6DM7Q5QPVU3E6YXL5HWMFYLQCBD45FRKZ4KTBBEVSFRKZX",
  token: "CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC",
  oracle: "GCGRIVJ4SDLEQNZIUT4ZU22G72KYO32UIZ2PVT43H3BYCHZKCTUHHWIX",
  buyer: "GB3KQOESK7GPDZLHSA3VPGROIARACR6QKKJO4FXSSXARGWVYKPVOIVCK",
  seller: "GBCBEI5FEEDNU663YMD4ABZYIH6VIKVBSQXAG6QHBCEB25S546MXPLZM",
} as const;

export const config = {
  rpcUrl: process.env.NEXT_PUBLIC_STELLAR_RPC_URL || TESTNET.rpcUrl,
  contractId: process.env.NEXT_PUBLIC_ESCROW_CONTRACT_ID || TESTNET.contractId,
  token: process.env.NEXT_PUBLIC_TOKEN_SAC_ID || TESTNET.token,
  oracle: process.env.NEXT_PUBLIC_ORACLE_ADDRESS || TESTNET.oracle,
  seller: process.env.NEXT_PUBLIC_SELLER_ADDRESS || TESTNET.seller,
};

export const expert = "https://stellar.expert/explorer/testnet";
export const lab = `https://lab.stellar.org/r/testnet/contract/${config.contractId}`;

export const orderOne = {
  id: 1n,
  buyer: TESTNET.buyer,
  seller: TESTNET.seller,
  oracle: TESTNET.oracle,
  token: TESTNET.token,
  amount: 10_000_000n,
  deadline_ledger: 6069628,
  status: "Funded",
} as const;

export const orderOneTransactions = {
  create: "0c387af065a063ef075a4ba7c2b8ff9b29e7d63c0cec10ad1775852a1d5b9def",
  fund: "90aff6f2794b84038d2d6b6ab05372ec54ec4db437cc5a60a1936c00b0ee8515",
};
