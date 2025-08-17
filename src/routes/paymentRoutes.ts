// routes/paymentRoutes.ts
import { Router } from 'express';
import { PaymentController } from '../controllers/PaymentController';

const router = Router();
const paymentController = new PaymentController();

router.post('/payments', (req, res) => paymentController.processPayment(req, res));
router.get('/payments/:transactionId', (req, res) => paymentController.getTransaction(req, res));

export default router;