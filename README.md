# EscudoPay

Infraestructura de custodia programable (escrow) sobre Stellar Testnet para comercio y despachos interprovinciales en Peru y Sudamerica.

## 1. Problema y Usuario Objetivo
En el comercio entre provincias y Lima, las partes enfrentan desconfianza por estafas con comprobantes adulterados y retencion indebida de mercaderia. EscudoPay ofrece una garantia descentralizada para compradores, mayoristas y comercios que operan mediante agencias de encomienda.

## 2. Solucion
Un protocolo de custodia con plazos de vencimiento (*timebounds*) y arbitraje mediante evidencia de despacho. Los fondos quedan bloqueados en un contrato Soroban hasta que se confirma la entrega o se ejecuta un reembolso automatico por expiracion.

## 3. Arquitectura
- `contracts/escudo_escrow`: Contrato inteligente en Rust (Soroban SDK).
- `backend/`: Oraculo liviano en FastAPI para verificacion de guias de encomienda.
- `frontend/`: Aplicacion web con Stellar Wallets Kit y conexion a Testnet.
- `docs/`: Diagramas de flujo y arquitectura tecnica.

## 4. Ejecucion Local
Instrucciones detalladas de instalacion y ejecucion para cada componente en desarrollo.

## 5. Direcciones y Contrato en Testnet
- Red: Stellar Testnet
- Contract ID: `PENDIENTE_DE_DESPLIEGUE`
- Explorador: `https://stellar.expert/explorer/testnet`

## 6. Integrantes
- Equipo EscudoPay - Buildathon Stellar Codember Peru 2026

## 7. Declaracion de Codigo Previo e IA
- Codigo nuevo desarrollado durante el periodo de la buildathon.
- Asistencia de herramientas de inteligencia artificial para diseño y aceleracion de desarrollo.
