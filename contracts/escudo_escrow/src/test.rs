#![cfg(test)]

use super::*;
use soroban_sdk::{
    testutils::{Address as _, Ledger},
    token::{Client as TokenClient, StellarAssetClient},
    Address, Env,
};

struct TestContext {
    env: Env,
    contract_id: Address,
    buyer: Address,
    seller: Address,
    oracle: Address,
    token_address: Address,
}

fn setup_test_env() -> TestContext {
    let env = Env::default();
    env.mock_all_auths();

    let contract_id = env.register(EscudoEscrowContract, ());
    let buyer = Address::generate(&env);
    let seller = Address::generate(&env);
    let oracle = Address::generate(&env);

    let token_admin = Address::generate(&env);
    let sac = env.register_stellar_asset_contract_v2(token_admin);
    let token_address = sac.address();

    let token_admin_client = StellarAssetClient::new(&env, &token_address);
    token_admin_client.mint(&buyer, &1_000);

    TestContext {
        env,
        contract_id,
        buyer,
        seller,
        oracle,
        token_address,
    }
}

#[test]
fn test_happy_path_create_fund_release() {
    let ctx = setup_test_env();
    let client = EscudoEscrowContractClient::new(&ctx.env, &ctx.contract_id);
    let token = TokenClient::new(&ctx.env, &ctx.token_address);
    let deadline = ctx.env.ledger().sequence() + 100;

    let order_id = client.create_order(
        &ctx.buyer,
        &ctx.seller,
        &ctx.oracle,
        &ctx.token_address,
        &250,
        &deadline,
    );
    assert_eq!(order_id, 1);

    let order = client.get_order(&order_id);
    assert_eq!(order.status, OrderStatus::Created);
    assert_eq!(order.amount, 250);

    client.fund_order(&order_id);
    assert_eq!(token.balance(&ctx.buyer), 750);
    assert_eq!(token.balance(&ctx.contract_id), 250);
    assert_eq!(client.get_order(&order_id).status, OrderStatus::Funded);

    client.release_order(&order_id, &ctx.buyer);
    assert_eq!(token.balance(&ctx.contract_id), 0);
    assert_eq!(token.balance(&ctx.seller), 250);
    assert_eq!(client.get_order(&order_id).status, OrderStatus::Released);
}

#[test]
fn test_oracle_can_release_order() {
    let ctx = setup_test_env();
    let client = EscudoEscrowContractClient::new(&ctx.env, &ctx.contract_id);
    let token = TokenClient::new(&ctx.env, &ctx.token_address);
    let deadline = ctx.env.ledger().sequence() + 100;

    let order_id = client.create_order(
        &ctx.buyer,
        &ctx.seller,
        &ctx.oracle,
        &ctx.token_address,
        &300,
        &deadline,
    );
    client.fund_order(&order_id);

    client.release_order(&order_id, &ctx.oracle);
    assert_eq!(token.balance(&ctx.seller), 300);
    assert_eq!(client.get_order(&order_id).status, OrderStatus::Released);
}

#[test]
fn test_refund_after_deadline() {
    let ctx = setup_test_env();
    let client = EscudoEscrowContractClient::new(&ctx.env, &ctx.contract_id);
    let token = TokenClient::new(&ctx.env, &ctx.token_address);
    let deadline = ctx.env.ledger().sequence() + 50;

    let order_id = client.create_order(
        &ctx.buyer,
        &ctx.seller,
        &ctx.oracle,
        &ctx.token_address,
        &400,
        &deadline,
    );
    client.fund_order(&order_id);
    assert_eq!(token.balance(&ctx.buyer), 600);

    // Avanzar secuencia de ledger mas alla del deadline
    ctx.env.ledger().with_mut(|li| {
        li.sequence_number = deadline + 1;
    });

    client.refund_order(&order_id);
    assert_eq!(token.balance(&ctx.buyer), 1_000);
    assert_eq!(token.balance(&ctx.contract_id), 0);
    assert_eq!(client.get_order(&order_id).status, OrderStatus::Refunded);
}

#[test]
#[should_panic(expected = "Error(Contract, #4)")]
fn test_refund_before_deadline_fails() {
    let ctx = setup_test_env();
    let client = EscudoEscrowContractClient::new(&ctx.env, &ctx.contract_id);
    let deadline = ctx.env.ledger().sequence() + 50;

    let order_id = client.create_order(
        &ctx.buyer,
        &ctx.seller,
        &ctx.oracle,
        &ctx.token_address,
        &100,
        &deadline,
    );
    client.fund_order(&order_id);

    // Debe fallar con DeadlineNotReached (#4)
    client.refund_order(&order_id);
}

#[test]
#[should_panic(expected = "Error(Contract, #3)")]
fn test_seller_cannot_release_order() {
    let ctx = setup_test_env();
    let client = EscudoEscrowContractClient::new(&ctx.env, &ctx.contract_id);
    let deadline = ctx.env.ledger().sequence() + 50;

    let order_id = client.create_order(
        &ctx.buyer,
        &ctx.seller,
        &ctx.oracle,
        &ctx.token_address,
        &100,
        &deadline,
    );
    client.fund_order(&order_id);

    // El vendedor no tiene permiso para liberar fondos por si mismo (#3 Unauthorized)
    client.release_order(&order_id, &ctx.seller);
}
