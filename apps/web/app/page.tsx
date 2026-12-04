"use client";

import { useRef, useState, type FormEvent } from "react";
import { Transaction, TransactionBuilder, scValToNative } from "@stellar/stellar-sdk";
import Link from "next/link";
import { config, expert, lab, orderOne, orderOneTransactions, TESTNET } from "../lib/config";
import {
  checkTransaction,
  errorMessage,
  formatXlm,
  parseOrderId,
  prepareAction,
  readOrder,
  submitSignedTransaction,
  transactionHash,
  type Action,
  type Order,
} from "../lib/escrow";

const actions = {
  create_order: { title: "Crear", help: "Tu cuenta conectada será el comprador de la nueva orden." },
  fund_order: { title: "Fondear", help: "El comprador transfiere el monto al contrato desde una orden Created." },
  release_order: { title: "Liberar", help: "El comprador o el oráculo transfiere la custodia al vendedor desde una orden Funded." },
  refund_order: { title: "Reembolsar", help: "El comprador recupera la custodia de una orden Funded al alcanzar el ledger de vencimiento." },
} satisfies Record<Action, { title: string; help: string }>;

type Prepared = Awaited<ReturnType<typeof prepareAction>>;
type Receipt = {
  hash: string;
  prepared: Prepared;
  status: "pending" | "success" | "failed";
  message: string;
};

const isOriginalContract = config.contractId === TESTNET.contractId;

function External({ href, children }: { href: string; children: React.ReactNode }) {
  return <a href={href} target="_blank" rel="noreferrer">{children}</a>;
}

function AddressLink({ address }: { address: string }) {
  const kind = address.startsWith("C") ? "contract" : "account";
  return (
    <span className="address">
      <External href={`${expert}/${kind}/${address}`}>{address}</External>
    </span>
  );
}

function OrderDetails({ order, ledger }: { order: Order; ledger?: number }) {
  const historical = ledger === undefined;
  return (
    <div className="order-result">
      <div className="result-top">
        <div>
          <p className={historical ? "result-source historical" : "result-source"}>
            {historical ? "Demo · Registro histórico" : `Respuesta de Soroban · Ledger ${ledger}`}
          </p>
          <h3>Orden #{order.id.toString()}</h3>
        </div>
        <span className={`status-pill ${order.status.toLowerCase()}`}>{order.status}</span>
      </div>
      <dl className="metrics">
        <div>
          <dt>Monto</dt>
          <dd>{order.token === TESTNET.token ? formatXlm(order.amount) : order.amount.toString()}</dd>
          <dd className="secondary">
            {order.amount.toString()} {order.token === TESTNET.token ? "stroops" : "unidades mínimas"}
          </dd>
        </div>
        <div>
          <dt>Ledger de vencimiento</dt>
          <dd>{order.deadline_ledger}</dd>
          {ledger !== undefined && (
            <dd className="secondary">
              {ledger >= order.deadline_ledger ? "Plazo alcanzado" : `Faltan ${order.deadline_ledger - ledger} ledgers`}
            </dd>
          )}
        </div>
      </dl>
      <dl className="participants">
        <div><dt>Comprador</dt><dd><AddressLink address={order.buyer} /></dd></div>
        <div><dt>Vendedor</dt><dd><AddressLink address={order.seller} /></dd></div>
        <div><dt>Oráculo</dt><dd><AddressLink address={order.oracle} /></dd></div>
        <div><dt>Token SAC</dt><dd><AddressLink address={order.token} /></dd></div>
      </dl>
      {order.id === 1n && isOriginalContract && (
        <div className="link-row">
          <External href={`${expert}/tx/${orderOneTransactions.create}`}>TX de creación</External>
          <External href={`${expert}/tx/${orderOneTransactions.fund}`}>TX de fondeo</External>
        </div>
      )}
    </div>
  );
}

type Freighter = typeof import("@stellar/freighter-api");

async function requireTestnet(freighter: Freighter) {
  const network = await freighter.getNetworkDetails();
  if (network.error) throw new Error(network.error.message || "No se pudo verificar la red de Freighter.");
  if (network.networkPassphrase !== TESTNET.networkPassphrase) {
    throw new Error("Selecciona Stellar Testnet en Freighter e inténtalo de nuevo.");
  }
}

export default function Home() {
  const [query, setQuery] = useState("1");
  const [observed, setObserved] = useState<{ order: Order; ledger?: number }>();
  const [reading, setReading] = useState(false);
  const [readError, setReadError] = useState("");
  const readRequest = useRef(0);
  const [address, setAddress] = useState("");
  const [action, setAction] = useState<Action>("create_order");
  const [fields, setFields] = useState({
    orderId: "1", seller: config.seller, oracle: config.oracle, amount: "1", ledgers: "1000",
  });
  const [deliveryChecked, setDeliveryChecked] = useState(false);
  const [prepared, setPrepared] = useState<Prepared>();
  const [receipt, setReceipt] = useState<Receipt>();
  const [busy, setBusy] = useState("");
  const [actionError, setActionError] = useState("");

  async function inspect(input: string) {
    const request = ++readRequest.current;
    setQuery(input);
    setReading(true);
    setReadError("");
    setObserved(undefined);
    try {
      const data = await readOrder(parseOrderId(input));
      if (request === readRequest.current) setObserved(data);
    } catch (error) {
      if (request === readRequest.current) setReadError(errorMessage(error));
    } finally {
      if (request === readRequest.current) setReading(false);
    }
  }

  function showDemo() {
    readRequest.current += 1;
    setQuery("1");
    setReading(false);
    setReadError("");
    setObserved({ order: orderOne });
  }

  async function connect() {
    setBusy("Abriendo Freighter…");
    setActionError("");
    try {
      const freighter = await import("@stellar/freighter-api");
      const { isConnected } = await freighter.isConnected();
      if (!isConnected) throw new Error("Freighter no está disponible. Puedes seguir consultando órdenes en modo lectura.");
      const access = await freighter.requestAccess();
      if (access.error || !access.address) {
        throw new Error(access.error?.message || "Freighter no devolvió una cuenta. Desbloquea la extensión.");
      }
      await requireTestnet(freighter);
      setAddress(access.address);
    } catch (error) {
      setActionError(errorMessage(error));
    } finally {
      setBusy("");
    }
  }

  async function activeWallet() {
    const freighter = await import("@stellar/freighter-api");
    await requireTestnet(freighter);
    const active = await freighter.getAddress();
    if (active.error || active.address !== address) {
      setAddress("");
      setPrepared(undefined);
      throw new Error("La cuenta activa cambió o se bloqueó. Vuelve a conectar Freighter.");
    }
    return freighter;
  }

  async function prepare(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setActionError("");
    setPrepared(undefined);
    setBusy("Simulando con Soroban…");
    try {
      await activeWallet();
      setPrepared(await prepareAction(action, address, fields));
    } catch (error) {
      setActionError(errorMessage(error));
    } finally {
      setBusy("");
    }
  }

  async function confirm(current: Receipt) {
    setBusy("Buscando confirmación en Testnet…");
    const result = await checkTransaction(current.hash);
    if (result.status === "NOT_FOUND") {
      const expired = Number(result.latestLedgerCloseTime) > Number(current.prepared.tx.timeBounds?.maxTime);
      setReceipt({
        ...current,
        status: expired ? "failed" : "pending",
        message: expired
          ? "Venció el plazo de la transacción y el RPC no encontró el hash."
          : "El RPC aún no confirma la transacción. Vuelve a consultar el hash.",
      });
      return;
    }
    if (result.status === "FAILED") {
      const code = result.resultXdr.result.type;
      setReceipt({ ...current, status: "failed", message: `La transacción falló en el ledger ${result.ledger} (${code}).` });
      return;
    }
    const id = current.prepared.orderId ??
      (result.returnValue ? scValToNative(result.returnValue) : undefined);
    setReceipt({
      ...current,
      status: "success",
      message: `Confirmada en el ledger ${result.ledger}${typeof id === "bigint" ? ` · Orden #${id}` : ""}.`,
    });
    if (typeof id === "bigint") {
      const orderId = id.toString();
      setFields((previous) => ({ ...previous, orderId }));
      await inspect(orderId);
    }
  }

  async function send() {
    if (!prepared) return;
    setActionError("");
    setBusy("Esperando tu firma en Freighter…");
    setPrepared(undefined);
    try {
      const freighter = await activeWallet();
      const maxTime = Number(prepared.tx.timeBounds?.maxTime);
      if (Date.now() / 1000 >= maxTime) throw new Error("La preparación venció. Vuelve a simular.");
      const signed = await freighter.signTransaction(prepared.tx.toXDR(), {
        address,
        networkPassphrase: TESTNET.networkPassphrase,
      });
      if (signed.error || !signed.signedTxXdr) {
        throw new Error(signed.error?.message || "Freighter no devolvió una transacción firmada.");
      }
      const tx = TransactionBuilder.fromXDR(signed.signedTxXdr, TESTNET.networkPassphrase);
      const hash = transactionHash(prepared.tx);
      if (!(tx instanceof Transaction) || transactionHash(tx) !== hash) {
        throw new Error("La transacción firmada difiere de la operación preparada.");
      }
      if (Date.now() / 1000 >= maxTime) throw new Error("La firma llegó después del vencimiento. Vuelve a simular.");
      const current: Receipt = { hash, status: "pending", prepared, message: "Enviando al RPC de Testnet…" };
      setReceipt(current);
      setBusy("Enviando a Testnet…");
      try {
        const submitted = await submitSignedTransaction(tx);
        if (submitted.status === "ERROR") {
          const code = submitted.errorResult?.result.type;
          setReceipt({ ...current, status: "failed", message: `El RPC rechazó el envío${code ? ` (${code})` : ""}.` });
          return;
        }
        if (submitted.status === "TRY_AGAIN_LATER") {
          setReceipt({ ...current, message: "RPC ocupado (TRY_AGAIN_LATER). Consulta el hash antes de intentar de nuevo." });
          return;
        }
        await confirm({ ...current, message: "Enviada al RPC. Pendiente de confirmación." });
      } catch (error) {
        setReceipt({ ...current, message: `No se confirmó la transacción. ${errorMessage(error)}` });
      }
    } catch (error) {
      setActionError(errorMessage(error));
    } finally {
      setBusy("");
    }
  }

  async function refreshReceipt() {
    if (!receipt) return;
    setActionError("");
    try {
      await confirm(receipt);
    } catch (error) {
      setActionError(errorMessage(error));
    } finally {
      setBusy("");
    }
  }

  function chooseAction(next: Action) {
    setAction(next);
    setPrepared(undefined);
    setActionError("");
    setDeliveryChecked(false);
  }

  function updateField(key: keyof typeof fields, value: string) {
    setFields((current) => ({ ...current, [key]: value }));
    setPrepared(undefined);
  }

  const amountIsXlm = config.token === TESTNET.token;

  return (
    <>
      <header className="site-header">
        <div className="shell topbar">
          <Link className="brand" href="/" aria-label="Inicio de EscudoPay">
            <span className="brand-mark" aria-hidden="true"><span /></span>
            EscudoPay
          </Link>
          <span className="network"><span aria-hidden="true" /> Stellar Testnet</span>
        </div>
      </header>
      <main className="shell">
        <section className="hero" aria-labelledby="title">
          <h1 id="title">Custodia en Stellar</h1>
          <p>Consulta órdenes y gestiona pagos de prueba mediante un contrato Soroban.</p>
          <div className="hero-links">
            <External href={`${expert}/contract/${config.contractId}`}>Contrato en Stellar Expert</External>
            <External href={lab}>Abrir en Stellar Lab</External>
          </div>
        </section>

        <div className="workspace">
          <section className="panel" aria-labelledby="inspect-title">
            <div className="panel-heading">
              <h2 id="inspect-title">Consultar una orden</h2>
              <p>Consulta en vivo y sin wallet con <code>get_order</code>.</p>
            </div>
            <form className="query-form" onSubmit={(event) => { event.preventDefault(); void inspect(query); }}>
              <label htmlFor="query-id">ID de la orden</label>
              <div className="input-row">
                <input id="query-id" inputMode="numeric" pattern="[0-9]+" required value={query}
                  onChange={(event) => setQuery(event.target.value)} />
                <button className="button primary" disabled={reading} type="submit">Consultar</button>
              </div>
            </form>
            <div className="quick-actions">
              <button className="button secondary-button" disabled={reading} onClick={() => void inspect("1")}>Consultar Orden #1</button>
              {isOriginalContract && <button className="button text-button" onClick={showDemo}>Ver registro histórico</button>}
            </div>
            <div aria-live="polite" aria-busy={reading}>
              {reading && <p className="notice">Consultando Soroban…</p>}
              {readError && <p className="notice error">{readError}</p>}
              {observed && <OrderDetails order={observed.order} ledger={observed.ledger} />}
            </div>
          </section>
          <section className="panel" aria-labelledby="act-title">
            <div className="panel-heading">
              <h2 id="act-title">Operar la custodia</h2>
              <p>Simula la operación, revísala y firma con Freighter.</p>
            </div>
            <div className="wallet-bar">
              <div>
                <strong>{address ? "Freighter conectado" : "Modo lectura"}</strong>
                {address ? <AddressLink address={address} /> : <span>Conecta tu wallet para operar.</span>}
              </div>
              <button className="button secondary-button" disabled={!!busy}
                onClick={address ? () => { setAddress(""); setPrepared(undefined); setActionError(""); } : connect}>
                {address ? "Desconectar" : "Conectar Freighter"}
              </button>
            </div>
            <fieldset className="action-switch" aria-label="Acción de custodia" disabled={!!busy}>
              {(Object.keys(actions) as Action[]).map((key) => (
                <button className="action-button" aria-pressed={key === action} key={key} onClick={() => chooseAction(key)}>
                  {actions[key].title}
                </button>
              ))}
            </fieldset>
            <p className="action-help">{actions[action].help}</p>
            <form onSubmit={prepare}>
              <fieldset className="action-fields" disabled={!!busy} aria-label="Datos de la operación">
                {action === "create_order" ? (
                  <>
                    <label>Vendedor<input value={fields.seller} required spellCheck={false}
                      onChange={(event) => updateField("seller", event.target.value)} /></label>
                    <label>Oráculo<input value={fields.oracle} required spellCheck={false}
                      onChange={(event) => updateField("oracle", event.target.value)} /></label>
                    <div className="field-pair">
                      <label>{amountIsXlm ? "Monto en XLM" : "Monto en unidades mínimas"}
                        <input value={fields.amount} required inputMode={amountIsXlm ? "decimal" : "numeric"}
                          onChange={(event) => updateField("amount", event.target.value)} />
                      </label>
                      <label>Plazo en ledgers<input value={fields.ledgers} required inputMode="numeric"
                        onChange={(event) => updateField("ledgers", event.target.value)} /></label>
                    </div>
                  </>
                ) : (
                  <label>ID de la orden<input required inputMode="numeric" pattern="[0-9]+" value={fields.orderId}
                    onChange={(event) => updateField("orderId", event.target.value)} /></label>
                )}
                {action === "release_order" && (
                  <label className="checkbox">
                    <input type="checkbox" checked={deliveryChecked}
                      onChange={(event) => { setDeliveryChecked(event.target.checked); setPrepared(undefined); }} />
                    Confirmo que revisé la entrega fuera de cadena.
                  </label>
                )}
                <button className="button primary" type="submit"
                  disabled={!address || !!busy || receipt?.status === "pending" || (action === "release_order" && !deliveryChecked)}>
                  Preparar {actions[action].title.toLowerCase()}
                </button>
              </fieldset>
            </form>
            {prepared && (
              <div className="notice prepared">
                <strong>Simulación aprobada</strong>
                <span>{prepared.summary} · Comisión máxima {formatXlm(BigInt(prepared.tx.fee))}</span>
                <button className="button primary" disabled={!!busy} onClick={() => void send()}>Firmar y enviar</button>
              </div>
            )}
            <div aria-live="polite">
              {busy && <p className="notice">{busy}</p>}
              {actionError && <p className="notice error">{actionError}</p>}
              {receipt && (
                <div className={`notice receipt ${receipt.status === "failed" ? "error" : ""}`}>
                  <strong>{actions[receipt.prepared.action].title} · {receipt.message}</strong>
                  <span className="address"><External href={`${expert}/tx/${receipt.hash}`}>{receipt.hash}</External></span>
                  {receipt.status === "pending" && (
                    <button className="button secondary-button" disabled={!!busy} onClick={() => void refreshReceipt()}>Consultar confirmación</button>
                  )}
                </div>
              )}
            </div>
          </section>
        </div>
        <aside className="manual-note">
          <strong>Verificación de entrega manual</strong>
          <p>El comprador o el oráculo revisa la entrega fuera de cadena. EscudoPay solo registra la custodia y las operaciones firmadas en Testnet.</p>
        </aside>
        <footer className="site-footer">
          <div><strong>EscudoEscrow</strong><AddressLink address={config.contractId} /></div>
          <div><strong>Token SAC</strong><AddressLink address={config.token} /></div>
        </footer>
      </main>
    </>
  );
}
