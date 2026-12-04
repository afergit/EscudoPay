# EscudoPay

EscudoPay es una aplicación de custodia descentralizada para comercio y encomiendas interprovinciales. El comprador deposita XLM de prueba en un contrato de Stellar Soroban. El comprador o el oráculo puede autorizar la liberación al vendedor. Al alcanzar el ledger de vencimiento, el comprador puede solicitar el reembolso si la orden sigue fondeada.

## Enlaces clave

| Entregable | Enlace o estado |
| --- | --- |
| Repositorio público de GitHub | [afergit/EscudoPay](https://github.com/afergit/EscudoPay) |
| Aplicación web desplegada en Testnet | Pendiente de publicar en Vercel y añadir la URL |
| Video demo (≤ 3:00 min) | Pendiente de añadir la URL |
| Contrato EscudoEscrow | [Stellar Expert](https://stellar.expert/explorer/testnet/contract/CD5JRB4WKI6DM7Q5QPVU3E6YXL5HWMFYLQCBD45FRKZ4KTBBEVSFRKZX) · [Stellar Lab](https://lab.stellar.org/r/testnet/contract/CD5JRB4WKI6DM7Q5QPVU3E6YXL5HWMFYLQCBD45FRKZ4KTBBEVSFRKZX) |

## Contrato en Stellar Testnet

| Dato | Valor |
| --- | --- |
| RPC | `https://soroban-testnet.stellar.org:443` |
| Passphrase | `Test SDF Network ; September 2015` |
| Contract ID | `CD5JRB4WKI6DM7Q5QPVU3E6YXL5HWMFYLQCBD45FRKZ4KTBBEVSFRKZX` |
| Deployer / oráculo (`escudopay-deployer`) | `GCGRIVJ4SDLEQNZIUT4ZU22G72KYO32UIZ2PVT43H3BYCHZKCTUHHWIX` |
| Comprador de prueba (`escudopay-buyer`) | `GB3KQOESK7GPDZLHSA3VPGROIARACR6QKKJO4FXSSXARGWVYKPVOIVCK` |
| Vendedor de prueba (`escudopay-seller`) | `GBCBEI5FEEDNU663YMD4ABZYIH6VIKVBSQXAG6QHBCEB25S546MXPLZM` |
| Token SAC (XLM nativo de Testnet) | `CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC` |
| Hash del WASM cargado | `6dc122601b4797660363a0689cd3a999db44f74666e3f242672404116f1a3ac2` |

| Operación | Hash en Stellar Expert |
| --- | --- |
| Carga de WASM | [`5d36a0c4eba3a2f5a8095660ac8474fe2f78bf7658cbba7a68c82b5cfb59872b`](https://stellar.expert/explorer/testnet/tx/5d36a0c4eba3a2f5a8095660ac8474fe2f78bf7658cbba7a68c82b5cfb59872b) |
| Creación de la instancia | [`c63d91be691bf14a2a3a138be8701932363db499e1e5239c5d82726612753395`](https://stellar.expert/explorer/testnet/tx/c63d91be691bf14a2a3a138be8701932363db499e1e5239c5d82726612753395) |
| Orden #1 · `create_order` | [`0c387af065a063ef075a4ba7c2b8ff9b29e7d63c0cec10ad1775852a1d5b9def`](https://stellar.expert/explorer/testnet/tx/0c387af065a063ef075a4ba7c2b8ff9b29e7d63c0cec10ad1775852a1d5b9def) |
| Orden #1 · `fund_order` | [`90aff6f2794b84038d2d6b6ab05372ec54ec4db437cc5a60a1936c00b0ee8515`](https://stellar.expert/explorer/testnet/tx/90aff6f2794b84038d2d6b6ab05372ec54ec4db437cc5a60a1936c00b0ee8515) |

La Orden #1 quedó en `Funded` por `10000000` stroops (1 XLM), con vencimiento en el ledger `6069628`. **Consultar Orden #1** ejecuta `get_order` contra Soroban RPC y muestra el resultado en el ledger de la consulta. **Ver registro histórico** muestra los datos del fondeo original y funciona aunque el RPC esté fuera de servicio.

## Ejecutar la web localmente

Requiere Node.js 22 (22.12 o posterior) y npm. Desde WSL:

```bash
cd /home/ubuntu/EscudoPay/apps/web
npm install
npm run build
npm run dev
```

Abre [http://localhost:3000](http://localhost:3000) en un navegador de escritorio. Para probar el build de producción, detén el servidor de desarrollo y ejecuta `npm run start`. El build ejecuta ESLint y la comprobación de TypeScript de Next.js.

1. Selecciona **Consultar Orden #1**. También puedes consultar cualquier ID de orden. Estas consultas funcionan sin Freighter.
2. Para probar escrituras, habilita **Stellar Testnet** en Freighter y conecta una cuenta de prueba fondeada. Crea una orden nueva con un vendedor distinto del comprador. Los campos de vendedor y oráculo vienen precargados con las cuentas públicas del proyecto y son editables.
3. Prepara la operación para simularla y ver la comisión. Selecciona **Firmar y enviar** y revisa la solicitud en Freighter. Tras confirmarla en Testnet, la web muestra el hash en Stellar Expert y consulta el estado de la orden.
4. Usa el ID de la orden nueva para fondear y, luego, probar la liberación o el reembolso. Para probar ambos desenlaces, usa dos órdenes nuevas. La Orden #1 sirve como referencia histórica y de lectura para la demo.

La configuración predeterminada funciona sin archivo de entorno. Para usar otro endpoint, contrato o cuentas de **la misma Testnet**, copia `.env.example` a `.env.local` dentro de `apps/web`.

| Variable pública opcional | Uso |
| --- | --- |
| `NEXT_PUBLIC_STELLAR_RPC_URL` | Endpoint Soroban RPC con CORS habilitado |
| `NEXT_PUBLIC_ESCROW_CONTRACT_ID` | Instancia con la interfaz de EscudoEscrow |
| `NEXT_PUBLIC_TOKEN_SAC_ID` | Token para nuevas órdenes |
| `NEXT_PUBLIC_ORACLE_ADDRESS` | Cuenta G… precargada como oráculo |
| `NEXT_PUBLIC_SELLER_ADDRESS` | Cuenta G… precargada como vendedor |

Los valores `NEXT_PUBLIC_*` se incluyen en el código del navegador. Usa direcciones públicas y URLs sin credenciales. La web comprueba que tanto el RPC como Freighter estén en Stellar Testnet. Con el SAC nativo se ingresa el monto en XLM. Si configuras otro SAC, la web usa unidades mínimas.

## Desplegar la web en Vercel

Publica los cambios en GitHub e importa el repositorio en Vercel. Selecciona **Next.js** como framework, **`apps/web`** como Root Directory y **22.x** como versión de Node.js. Usa `npm run build` como comando de build y deja el directorio de salida predeterminado. Si cambias la configuración, añade las variables públicas en el proyecto de Vercel antes del build.

Con el proyecto importado y configurado, ejecuta desde la raíz del repositorio:

```bash
cd /home/ubuntu/EscudoPay
npx vercel@latest link --repo
npx vercel@latest deploy
npx vercel@latest deploy --prod
```

Selecciona el proyecto de `apps/web` al vincular. El primer despliegue genera una vista previa para probar **Consultar Orden #1**. Añade la URL del despliegue de producción a **Enlaces clave**. La aplicación de producción en Vercel sigue usando Stellar Testnet. [Guía de monorepos de Vercel](https://vercel.com/docs/monorepos)

## Compilar el contrato y desplegar una instancia de prueba

Se requiere Rust con `rustup` y Stellar CLI. La web ya apunta al contrato publicado y se puede ejecutar sin compilar ni desplegar Rust.

```bash
cd /home/ubuntu/EscudoPay/contracts/escudo_escrow
rustup target add wasm32v1-none
stellar contract build --out-dir target/demo-wasm
cargo test
```

Para crear una instancia independiente en Testnet, usa una identidad local de prueba con fondos. La operación devuelve un nuevo Contract ID. El comando usa un alias separado porque Stellar CLI sobrescribe un alias existente si se reutiliza.

```bash
stellar contract deploy \
  --wasm target/demo-wasm/escudo_escrow.wasm \
  --network testnet \
  --source-account escudopay-deployer \
  --alias escudopay-escrow-sandbox
```

Puedes usar el nuevo ID en `NEXT_PUBLIC_ESCROW_CONTRACT_ID` para probar esa instancia. Su contador de órdenes comienza vacío. [Documentación de Stellar CLI](https://developers.stellar.org/docs/tools/cli)

## Arquitectura y límites de la demo

- **On-chain.** [EscudoEscrow en Rust](contracts/escudo_escrow/src/lib.rs) mantiene las órdenes y el saldo en custodia, aplica los permisos y el vencimiento, ejecuta transferencias SAC y emite eventos. `create_order` crea el registro. `fund_order` requiere al comprador. `release_order` requiere al comprador o al oráculo. `refund_order` requiere al comprador y un ledger igual o posterior a `deadline_ledger`. Las dos últimas acciones requieren `Funded`.
- **Web.** [`apps/web`](apps/web) usa Next.js y `@stellar/stellar-sdk` desde el navegador. Las consultas simulan `get_order` sin enviar una transacción. Las escrituras se simulan, se firman con Freighter y se envían al RPC. Las claves privadas permanecen en la wallet.
- **Entrega fuera de cadena.** La revisión de la evidencia de entrega es manual. La web pide una confirmación antes de preparar la liberación. El contrato verifica la firma del comprador o del oráculo. La demo carece de integración con agencias de encomiendas y de un servicio automático de oráculo.
- **Vencimiento.** Alcanzar el plazo habilita el reembolso. Hace falta que el comprador lo solicite y lo firme. El contrato permite liberar una orden que siga en `Funded` incluso después del plazo.
- **Disponibilidad.** Testnet puede reiniciarse y el almacenamiento Soroban puede archivarse. La web muestra el error del RPC y ofrece el registro histórico de la Orden #1. Restaurar almacenamiento queda fuera del flujo de la web.

## Equipo

**Equipo EscudoPay**, Buildathon Stellar Codember Perú 2026.

| Integrante | Responsabilidad | Rol en la demo |
| --- | --- | --- |
| **Alexander Colque** | Contrato Soroban y pruebas en Testnet. Explica los permisos de custodia, el vencimiento y las transacciones del contrato. | Comprador. Conecta Freighter, crea y fondea una orden nueva y autoriza la liberación. |
| **Diesel Aponte** | Aplicación web, integración con Freighter y verificación del flujo en el navegador. | Vendedor. Comparte su dirección pública de Testnet, consulta la orden y verifica la liberación en Stellar Expert. |

## Uso de IA y código previo

El contrato de custodia y sus pruebas ya estaban versionados y desplegados antes de incorporar la web. La interfaz, la integración con Freighter y esta actualización del README se prepararon con asistencia de IA (Codex). La implementación usa Next.js, React y los SDK de Stellar y Freighter como dependencias de terceros.
