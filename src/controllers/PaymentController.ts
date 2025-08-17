// controllers/PaymentController.ts
import { Request, Response } from 'express';
import { PaymentService } from '../services/PaymentService';
import { PaymentRequest, PaymentMethod, PaymentStatus } from '../types/payment';

export class PaymentController {
  private paymentService: PaymentService;

  constructor() {
    this.paymentService = new PaymentService();
  }

  async processPayment(req: Request, res: Response) {
    try {
      const {
        transactionId,
        idempotencyKey,
        userId,
        amount,
        currency = 'USD',
        paymentMethod,
        metadata
      } = req.body;

      // Validate required fields
      if (!transactionId || !idempotencyKey || !userId || !amount || !paymentMethod) {
        return res.status(400).json({
          error: 'Missing required fields: transactionId, idempotencyKey, userId, amount, paymentMethod'
        });
      }

      // Validate payment method
      if (!Object.values(PaymentMethod).includes(paymentMethod)) {
        return res.status(400).json({
          error: 'Invalid payment method'
        });
      }

      // Validate amount
      if (amount <= 0) {
        return res.status(400).json({
          error: 'Amount must be greater than 0'
        });
      }

      const paymentRequest: PaymentRequest = {
        transactionId,
        idempotencyKey,
        userId,
        amount,
        currency,
        paymentMethod,
        metadata
      };

      const result = await this.paymentService.processPayment(paymentRequest);
      
      return res.status(200).json(result);
      
    } catch (error) {
      console.error('Payment processing error:', error);
      
      if (error instanceof Error && error.message.includes('already exists')) {
        return res.status(409).json({
          error: 'Transaction conflict: ' + error.message
        });
      }
      
      return res.status(500).json({
        error: 'Internal server error'
      });
    }
  }

  async getTransaction(req: Request, res: Response) {
    try {
      const { transactionId } = req.params;
      
      if (!transactionId) {
        return res.status(400).json({
          error: 'Transaction ID is required'
        });
      }
      
      const transaction = await this.paymentService.getTransaction(transactionId);
      
      if (!transaction) {
        return res.status(404).json({
          error: 'Transaction not found'
        });
      }
      
      return res.status(200).json(transaction);
      
    } catch (error) {
      console.error('Get transaction error:', error);
      return res.status(500).json({
        error: 'Internal server error'
      });
    }
  }
}