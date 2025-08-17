import { pool } from "../config/database";

const createTransactionTable = async () => {
  try {
    const createPayment_transactionsTableQuery = `
      CREATE TABLE  IF NOT EXISTS payment_transactions (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        transaction_id VARCHAR(255) UNIQUE NOT NULL, -- External transaction ID
        idempotency_key VARCHAR(255) UNIQUE NOT NULL, -- For idempotency
        user_id UUID NOT NULL,
        amount DECIMAL(12, 2) NOT NULL,
        currency VARCHAR(3) NOT NULL DEFAULT 'USD',
        status VARCHAR(20) NOT NULL DEFAULT 'pending',
        payment_method VARCHAR(50) NOT NULL,
        gateway_transaction_id VARCHAR(255),
        metadata JSONB,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        completed_at TIMESTAMP WITH TIME ZONE,
        
        -- Indexes for performance
        INDEX idx_user_id (user_id),
        INDEX idx_status (status),
        INDEX idx_created_at (created_at),
        INDEX idx_idempotency_key (idempotency_key),
        INDEX idx_transaction_id (transaction_id)
      );
    `;

    await pool.query(createPayment_transactionsTableQuery);
    console.log("Table payment_transactions created successfully");


  } catch (error) {
    console.error("Error creating table:", error);
  }
};

const createAuditTable = async () => {
  try {
    const createAuditLogTableQuery = `
      CREATE TABLE  IF NOT EXISTS payment_audit_log (
            id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
            transaction_id UUID NOT NULL REFERENCES payment_transactions(id),
            action VARCHAR(50) NOT NULL,
            old_status VARCHAR(20),
            new_status VARCHAR(20),
            details JSONB,
            created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
            INDEX idx_transaction_id (transaction_id),
            INDEX idx_created_at (created_at)
        );
    `;

    await pool.query(createAuditLogTableQuery);
    console.log("Table createAuditLogTableQuery created successfully");


  } catch (error) {
    console.error("Error creating table:", error);
  }
};

export { createTransactionTable, createAuditTable }
