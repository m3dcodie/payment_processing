// services/PaymentService.ts
import { PoolClient } from 'pg';
import { v4 as uuidv4 } from 'uuid';
import { pool } from '../config/database';
import { PaymentRepository } from '../repositories/PaymentRepository';
import { PaymentGatewayService } from './PaymentGatewayService';
import { 
  PaymentRequest, 
  PaymentResponse, 
  PaymentStatus, 
  PaymentTransaction 
} from '../types/payment';

export class PaymentService {
  private repository: PaymentRepository;
  private gatewayService: PaymentGatewayService;

  constructor() {
    this.repository = new PaymentRepository();
    this.gatewayService = new PaymentGatewayService();
  }

  async processPayment(request: PaymentRequest): Promise<PaymentResponse> {
    let client: PoolClient | null = null;
    
    try {
      // Get a database client for transaction
      client = await pool.connect();
      
      // Start database transaction
      await client.query('BEGIN');
      
      // Check if transaction already exists (idempotency check)
      let existingTransaction = await this.repository.getTransactionByIdempotencyKey(
        request.idempotencyKey,
        client
      );
      
      // If exists and completed, return existing result
      if (existingTransaction && this.isFinalStatus(existingTransaction.status)) {
        await client.query('COMMIT');
        client.release();
        
        return {
          transactionId: existingTransaction.transactionId,
          status: existingTransaction.status,
          gatewayTransactionId: existingTransaction.gatewayTransactionId,
          createdAt: existingTransaction.createdAt,
          completedAt: existingTransaction.completedAt
        };
      }
      
      // If exists but not completed, check for duplicate request
      if (existingTransaction) {
        // Check if this is a duplicate request for the same transaction
        const sameTransaction = await this.repository.getTransactionByTransactionId(
          request.transactionId,
          client
        );
        
        if (sameTransaction && sameTransaction.idempotencyKey === request.idempotencyKey) {
          await client.query('COMMIT');
          client.release();
          
          return {
            transactionId: sameTransaction.transactionId,
            status: sameTransaction.status,
            gatewayTransactionId: sameTransaction.gatewayTransactionId,
            createdAt: sameTransaction.createdAt,
            completedAt: sameTransaction.completedAt
          };
        } else {
          // Different idempotency key for same transaction ID - this is an error
          throw new Error('Transaction ID already exists with different idempotency key');
        }
      }
      
      // Create new transaction record
      const newTransaction = await this.repository.createTransaction({
        transactionId: request.transactionId,
        idempotencyKey: request.idempotencyKey,
        userId: request.userId,
        amount: request.amount,
        currency: request.currency,
        status: PaymentStatus.PENDING,
        paymentMethod: request.paymentMethod,
        metadata: request.metadata
      }, client);
      
      // Log audit
      await this.repository.createAuditLog(
        newTransaction.id,
        'transaction_created',
        null,
        PaymentStatus.PENDING,
        { amount: request.amount, currency: request.currency },
        client
      );
      
      // Update status to processing
      const processingTransaction = await this.repository.updateTransactionStatus(
        request.transactionId,
        PaymentStatus.PROCESSING,
        undefined,
        client
      );
      
      await this.repository.createAuditLog(
        newTransaction.id,
        'status_updated',
        PaymentStatus.PENDING,
        PaymentStatus.PROCESSING,
        {},
        client
      );
      
      // Commit the transaction so other requests can see it
      await client.query('COMMIT');
      
      // Process payment with external gateway
      const gatewayResponse = await this.gatewayService.processPayment(
        request.amount,
        request.currency,
        request.paymentMethod,
        request.metadata || {}
      );
      
      // Update final status
      client = await pool.connect();
      await client.query('BEGIN');
      
      let finalTransaction: PaymentTransaction;
      
      if (gatewayResponse.success) {
        finalTransaction = await this.repository.updateTransactionStatus(
          request.transactionId,
          gatewayResponse.status,
          gatewayResponse.transactionId,
          client
        );
      } else {
        finalTransaction = await this.repository.updateTransactionStatus(
          request.transactionId,
          PaymentStatus.FAILED,
          undefined,
          client
        );
      }
      
      await this.repository.createAuditLog(
        newTransaction.id,
        'status_updated',
        PaymentStatus.PROCESSING,
        finalTransaction.status,
        { gatewayResponse },
        client
      );
      
      await client.query('COMMIT');
      client.release();
      
      return {
        transactionId: finalTransaction.transactionId,
        status: finalTransaction.status,
        gatewayTransactionId: finalTransaction.gatewayTransactionId,
        createdAt: finalTransaction.createdAt,
        completedAt: finalTransaction.completedAt
      };
      
    } catch (error) {
      // Rollback transaction if in progress
      if (client) {
        try {
          await client.query('ROLLBACK');
        } catch (rollbackError) {
          console.error('Rollback failed:', rollbackError);
        }
        client.release();
      }
      
      throw error;
    }
  }

  private isFinalStatus(status: PaymentStatus): boolean {
    return [PaymentStatus.COMPLETED, PaymentStatus.FAILED, PaymentStatus.CANCELLED].includes(status);
  }

  async getTransaction(transactionId: string): Promise<PaymentTransaction | null> {
    return await this.repository.getTransactionByTransactionId(transactionId);
  }
}