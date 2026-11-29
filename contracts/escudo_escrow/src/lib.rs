#![no_std]

use soroban_sdk::{
    contract, contracterror, contractimpl, contracttype, token, Address, Env, Symbol,
};

/// Duracion minima de almacenamiento en ledgers (~30 dias a ~5 seg/ledger).
const PERSISTENT_LIFETIME_THRESHOLD: u32 = 100_000;
const PERSISTENT_BUMP_AMOUNT: u32 = 518_400;

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum Error {
    OrderNotFound = 1,
    InvalidStatus = 2,
    Unauthorized = 3,
    DeadlineNotReached = 4,
    InvalidAmount = 5,
    InvalidDeadline = 6,
    SameBuyerAndSeller = 7,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub enum OrderStatus {
    Created,
    Funded,
    Released,
    Refunded,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Order {
    pub id: u64,
    pub buyer: Address,
    pub seller: Address,
    pub oracle: Address,
    pub token: Address,
    pub amount: i128,
    pub deadline_ledger: u32,
    pub status: OrderStatus,
}

#[contracttype]
pub enum DataKey {
    OrderCounter,
    Order(u64),
}

#[contract]
pub struct EscudoEscrowContract;

fn set_persistent<K, V>(env: &Env, key: &K, value: &V)
where
    K: soroban_sdk::IntoVal<Env, soroban_sdk::Val>,
    V: soroban_sdk::IntoVal<Env, soroban_sdk::Val>,
{
    env.storage().persistent().set(key, value);
    env.storage().persistent().extend_ttl(
        key,
        PERSISTENT_LIFETIME_THRESHOLD,
        PERSISTENT_BUMP_AMOUNT,
    );
}

#[contractimpl]
impl EscudoEscrowContract {
    /// Crea una nueva orden de custodia entre comprador y vendedor.
    /// Retorna el identificador unico (`order_id`) asignado a la orden.
    pub fn create_order(
        env: Env,
        buyer: Address,
        seller: Address,
        oracle: Address,
        token: Address,
        amount: i128,
        deadline_ledger: u32,
    ) -> Result<u64, Error> {
        buyer.require_auth();

        if amount <= 0 {
            return Err(Error::InvalidAmount);
        }
        if buyer == seller {
            return Err(Error::SameBuyerAndSeller);
        }
        if deadline_ledger <= env.ledger().sequence() {
            return Err(Error::InvalidDeadline);
        }

        let current_count: u64 = env
            .storage()
            .persistent()
            .get(&DataKey::OrderCounter)
            .unwrap_or(0);
        let next_id = current_count + 1;

        let order = Order {
            id: next_id,
            buyer: buyer.clone(),
            seller: seller.clone(),
            oracle,
            token,
            amount,
            deadline_ledger,
            status: OrderStatus::Created,
        };

        set_persistent(&env, &DataKey::Order(next_id), &order);
        set_persistent(&env, &DataKey::OrderCounter, &next_id);

        env.events().publish(
            (Symbol::new(&env, "order_created"), next_id),
            (buyer, seller, amount),
        );

        Ok(next_id)
    }

    /// Transfiere los fondos (token SAC, p. ej. USDC) desde el comprador hacia la boveda del contrato.
    pub fn fund_order(env: Env, order_id: u64) -> Result<(), Error> {
        let order_key = DataKey::Order(order_id);
        let mut order: Order = env
            .storage()
            .persistent()
            .get(&order_key)
            .ok_or(Error::OrderNotFound)?;

        order.buyer.require_auth();

        if order.status != OrderStatus::Created {
            return Err(Error::InvalidStatus);
        }

        let token_client = token::Client::new(&env, &order.token);
        token_client.transfer(&order.buyer, &env.current_contract_address(), &order.amount);

        order.status = OrderStatus::Funded;
        set_persistent(&env, &order_key, &order);

        env.events().publish(
            (Symbol::new(&env, "order_funded"), order_id),
            (order.buyer, order.amount),
        );

        Ok(())
    }

    /// Libera los fondos custodiados hacia el vendedor.
    /// Puede ser ejecutado unicamente por el comprador o el oraculo designado.
    pub fn release_order(env: Env, order_id: u64, caller: Address) -> Result<(), Error> {
        caller.require_auth();

        let order_key = DataKey::Order(order_id);
        let mut order: Order = env
            .storage()
            .persistent()
            .get(&order_key)
            .ok_or(Error::OrderNotFound)?;

        if caller != order.buyer && caller != order.oracle {
            return Err(Error::Unauthorized);
        }
        if order.status != OrderStatus::Funded {
            return Err(Error::InvalidStatus);
        }

        let token_client = token::Client::new(&env, &order.token);
        token_client.transfer(
            &env.current_contract_address(),
            &order.seller,
            &order.amount,
        );

        order.status = OrderStatus::Released;
        set_persistent(&env, &order_key, &order);

        env.events().publish(
            (Symbol::new(&env, "order_released"), order_id),
            (order.seller, order.amount),
        );

        Ok(())
    }

    /// Reembolsa los fondos al comprador si se supero el `deadline_ledger` sin liberacion.
    pub fn refund_order(env: Env, order_id: u64) -> Result<(), Error> {
        let order_key = DataKey::Order(order_id);
        let mut order: Order = env
            .storage()
            .persistent()
            .get(&order_key)
            .ok_or(Error::OrderNotFound)?;

        order.buyer.require_auth();

        if order.status != OrderStatus::Funded {
            return Err(Error::InvalidStatus);
        }
        if env.ledger().sequence() < order.deadline_ledger {
            return Err(Error::DeadlineNotReached);
        }

        let token_client = token::Client::new(&env, &order.token);
        token_client.transfer(&env.current_contract_address(), &order.buyer, &order.amount);

        order.status = OrderStatus::Refunded;
        set_persistent(&env, &order_key, &order);

        env.events().publish(
            (Symbol::new(&env, "order_refunded"), order_id),
            (order.buyer, order.amount),
        );

        Ok(())
    }

    /// Consulta el estado actual y los datos de una orden.
    pub fn get_order(env: Env, order_id: u64) -> Result<Order, Error> {
        env.storage()
            .persistent()
            .get(&DataKey::Order(order_id))
            .ok_or(Error::OrderNotFound)
    }
}

#[cfg(test)]
mod test;
