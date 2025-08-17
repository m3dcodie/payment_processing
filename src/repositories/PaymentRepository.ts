// repositories/PaymentRepository.ts
import { PoolClient } from 'pg';
import { pool } from '../config/database';
import { PaymentTransaction, PaymentStatus, PaymentMethod } from '../types/payment';

export class PaymentRepository {
  async createTransaction(
    transaction: Omit<PaymentTransaction, 'id' | 'createdAt' | 'updatedAt' | 'completedAt'>,
    client?: PoolClient
  ): Promise<PaymentTransaction> {
    const dbClient = client || pool;
    
    const query = `
      INSERT INTO payment_transactions (
        transaction_id, idempotency_key, user_id, amount, currency, 
        status, payment_method, metadata
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
      RETURNING *
    `;
    
    const values = [
      transaction.transactionId,
      transaction.idempotencyKey,
      transaction.userId,
      transaction.amount,
      transaction.currency,
      transaction.status,
      transaction.paymentMethod,
      transaction.metadata || {}
    ];
    
    const result = await dbClient.query(query, values);
    return result.rows[0];
  }

  async getTransactionByIdempotencyKey(
    idempotencyKey: string,
    client?: PoolClient
  ): Promise<PaymentTransaction | null> {
    const dbClient = client || pool;
    
    const query = `
      SELECT * FROM payment_transactions 
      WHERE idempotency_key = $1
    `;
    
    const result = await dbClient.query(query, [idempotencyKey]);
    return result.rows[0] || null;
  }

  async getTransactionByTransactionId(
    transactionId: string,
    client?: PoolClient
  ): Promise<PaymentTransaction | null> {
    const dbClient = client || pool;
    
    const query = `
      SELECT * FROM payment_transactions 
      WHERE transaction_id = $1
    `;
    
    const result = await dbClient.query(query, [transactionId]);
    return result.rows[0] || null;
  }

  async updateTransactionStatus(
    transactionId: string,
    status: PaymentStatus,
    gatewayTransactionId?: string,
    client?: PoolClient
  ): Promise<PaymentTransaction> {
    const dbClient = client || pool;
    
    const query = `
      UPDATE payment_transactions 
      SET status = $1, 
          gateway_transaction_id = COALESCE($2, gateway_transaction_id),
          completed_at = CASE 
            WHEN $1 IN ('completed', 'failed', 'cancelled') THEN CURRENT_TIMESTAMP 
            ELSE completed_at 
          END,
          updated_at = CURRENT_TIMESTAMP
      WHERE transaction_id = $3
      RETURNING *
    `;
    
    const result = await dbClient.query(query, [status, gatewayTransactionId, transactionId]);
    return result.rows[0];
  }

  async createAuditLog(
    transactionId: string,
    action: string,
    oldStatus: PaymentStatus | null,
    newStatus: PaymentStatus | null,
    details: Record<string, any>,
    client?: PoolClient
  ): Promise<void> {
    const dbClient = client || pool;
    
    const query = `
      INSERT INTO payment_audit_log (
        transaction_id, action, old_status, new_status, details
      ) VALUES ($1, $2, $3, $4, $5)
    `;
    
    await dbClient.query(query, [transactionId, action, oldStatus, newStatus, details]);
  }
}