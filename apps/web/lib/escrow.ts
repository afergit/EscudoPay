import {
  Account,
  Address,
  BASE_FEE,
  Contract,
  StrKey,
  TransactionBuilder,
  nativeToScVal,
  rpc,
  scValToNative,
  type Transaction,
  type xdr,
} from "@stellar/stellar-sdk";
import { config, TESTNET } from "./config";

const orderStatuses = ["Created", "Funded", "Released", "Refunded"] as const;
type OrderStatus = (typeof orderStatuses)[number];

export type Order = {
  id: bigint;
  buyer: string;
  seller: string;
  oracle: string;
  token: string;
  amount: bigint;
  deadline_ledger: number;
  status: OrderStatus;
};

export type Action = "create_order" | "fund_order" | "release_order" | "refund_order";

type ActionFields = {
  orderId: string;
  seller: string;
  oracle: string;
  amount: string;
  ledgers: string;
};

export const transactionTimeout = 180;

const contractErrors: Record<string, string> = {
  "1": "La orden no existe (OrderNotFound).",
  "2": "El estado de la orden no permite esta acción (InvalidStatus).",
  "3": "La cuenta no tiene permiso para liberar esta orden (Unauthorized).",
  "4": "Aún no se alcanza el ledger de vencimiento (DeadlineNotReached).",
  "5": "El monto debe ser mayor que cero (InvalidAmount).",
  "6": "El vencimiento debe ser posterior al ledger actual (InvalidDeadline).",
  "7": "El comprador y el vendedor deben ser distintos (SameBuyerAndSeller).",
};

export function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : String(error);
}

function simulationError(detail: string) {
  const match = detail.match(/Error\(Contract,\s*#(\d+)\)/);
  return new Error((match && contractErrors[match[1]]) || `Soroban rechazó la simulación. ${detail}`);
}

async function testnetServer() {
  const server = new rpc.Server(config.rpcUrl, { timeout: 12_000 });
  const network = await server.getNetwork();
  if (network.passphrase !== TESTNET.networkPassphrase) {
    throw new Error("El RPC configurado debe pertenecer a Stellar Testnet.");
  }
  return server;
}

function unsignedInteger(input: string, max: bigint, label: string) {
  const value = input.trim();
  if (!/^\d+$/.test(value) || value.length > max.toString().length ||
      BigInt(value) === 0n || BigInt(value) > max) {
    throw new Error(`${label} debe ser un entero entre 1 y ${max}.`);
  }
  return BigInt(value);
}

export function parseOrderId(input: string) {
  return unsignedInteger(input, (1n << 64n) - 1n, "El ID de la orden");
}

function accountInput(input: string, label: string) {
  const address = input.trim();
  if (!StrKey.isValidEd25519PublicKey(address)) {
    throw new Error(`${label} debe ser una dirección Stellar de cuenta válida (G…).`);
  }
  return address;
}

function parseAmount(input: string) {
  const value = input.trim();
  if (config.token !== TESTNET.token) {
    return unsignedInteger(value, (1n << 127n) - 1n, "El monto en unidades mínimas");
  }
  if (!/^\d{1,32}(\.\d{1,7})?$/.test(value)) {
    throw new Error("Ingresa un monto en XLM con hasta 7 decimales y usa un punto decimal.");
  }
  const [whole, fraction = ""] = value.split(".");
  return unsignedInteger(
    (BigInt(whole) * 10_000_000n + BigInt(fraction.padEnd(7, "0"))).toString(),
    (1n << 127n) - 1n,
    "El monto en stroops",
  );
}

export function formatXlm(amount: bigint) {
  const fraction = String(amount % 10_000_000n).padStart(7, "0").replace(/0+$/, "");
  return `${amount / 10_000_000n}${fraction ? `.${fraction}` : ""} XLM`;
}

function transaction(source: Account, action: Action | "get_order", args: xdr.ScVal[]) {
  return new TransactionBuilder(source, {
    fee: BASE_FEE,
    networkPassphrase: TESTNET.networkPassphrase,
  })
    .addOperation(new Contract(config.contractId).call(action, ...args))
    .setTimeout(transactionTimeout)
    .build();
}

async function simulate(server: rpc.Server, tx: Transaction) {
  const simulation = await server.simulateTransaction(tx);
  if (rpc.Api.isSimulationError(simulation)) {
    throw simulationError(simulation.error);
  }
  if (rpc.Api.isSimulationRestore(simulation)) {
    throw new Error("El contrato o la orden requiere restaurar su almacenamiento antes de continuar.");
  }
  return simulation;
}

export async function readOrder(id: bigint) {
  const server = await testnetServer();
  const tx = transaction(new Account(TESTNET.buyer, "0"), "get_order", [
    nativeToScVal(id, { type: "u64" }),
  ]);
  const simulation = await simulate(server, tx);
  if (!simulation.result) throw new Error("Soroban no devolvió los datos de la orden.");

  const value = scValToNative(simulation.result.retval);
  const status = Array.isArray(value?.status) ? value.status[0] : value?.status;
  if (value?.id !== id || typeof value.amount !== "bigint" ||
      typeof value.deadline_ledger !== "number" || !orderStatuses.includes(status) ||
      !["buyer", "seller", "oracle", "token"].every((key) => typeof value[key] === "string")) {
    throw new Error("La respuesta de Soroban no coincide con el formato de EscudoEscrow.");
  }

  const order: Order = {
    id,
    buyer: value.buyer,
    seller: value.seller,
    oracle: value.oracle,
    token: value.token,
    amount: value.amount,
    deadline_ledger: value.deadline_ledger,
    status,
  };
  return { order, ledger: simulation.latestLedger };
}

export async function prepareAction(action: Action, address: string, fields: ActionFields) {
  const server = await testnetServer();
  let args: xdr.ScVal[];
  let orderId: bigint | undefined;
  let summary: string;

  if (action === "create_order") {
    const seller = accountInput(fields.seller, "El vendedor");
    const oracle = accountInput(fields.oracle, "El oráculo");
    if (seller === address) throw new Error(contractErrors["7"]);
    const amount = parseAmount(fields.amount);
    const ledgers = Number(unsignedInteger(fields.ledgers, 4_294_967_295n, "El plazo en ledgers"));
    const { sequence } = await server.getLatestLedger();
    const deadline = sequence + ledgers;
    if (deadline > 4_294_967_295) throw new Error("El vencimiento supera el límite de u32.");
    args = [
      new Address(address).toScVal(),
      new Address(seller).toScVal(),
      new Address(oracle).toScVal(),
      new Address(config.token).toScVal(),
      nativeToScVal(amount, { type: "i128" }),
      nativeToScVal(deadline, { type: "u32" }),
    ];
    const displayAmount = config.token === TESTNET.token ? formatXlm(amount) : `${amount} unidades mínimas`;
    summary = `${displayAmount} · Vence en el ledger ${deadline}`;
  } else {
    orderId = parseOrderId(fields.orderId);
    args = [nativeToScVal(orderId, { type: "u64" })];
    if (action === "release_order") args.push(new Address(address).toScVal());
    summary = `Orden #${orderId}`;
  }

  const source = await server.getAccount(address);
  const tx = transaction(source, action, args);
  const simulation = await simulate(server, tx);
  if (!simulation.result) throw new Error("Soroban no devolvió una simulación de la operación.");
  if (simulation.result.auth.some((entry) =>
    entry.credentials.type !== "sorobanCredentialsSourceAccount")) {
    throw new Error("La operación requiere autorización de otra cuenta. Conecta la cuenta con el rol indicado.");
  }
  return { tx: rpc.assembleTransaction(tx, simulation).build(), summary, orderId, action };
}

export async function submitSignedTransaction(tx: Transaction) {
  const server = await testnetServer();
  return server.sendTransaction(tx);
}

export async function checkTransaction(hash: string) {
  const server = await testnetServer();
  let result = await server.getTransaction(hash);
  for (let attempt = 1; attempt < 8 && result.status === "NOT_FOUND"; attempt += 1) {
    await new Promise((resolve) => setTimeout(resolve, 1_500));
    result = await server.getTransaction(hash);
  }
  return result;
}

export function transactionHash(tx: Transaction) {
  return Array.from(tx.hash(), (byte) => byte.toString(16).padStart(2, "0")).join("");
}
