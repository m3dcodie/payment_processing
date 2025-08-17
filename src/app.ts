// app.ts
import express from 'express';
import dotenv from "dotenv";
import paymentRoutes from './routes/paymentRoutes';
import {createTransactionTable, createAuditTable }  from './data/createUserTable';

dotenv.config();
const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());

// Health check endpoint
app.get('/health', (req, res) => {
  res.status(200).json({ status: 'OK', timestamp: new Date().toISOString() });
});

//Database connection check
createTransactionTable();
createAuditTable();

// Payment routes
app.use('/api', paymentRoutes);

app.listen(PORT, () => {
  console.log(`Payment service running on port ${PORT}`);
});

// Graceful shutdown
process.on('SIGTERM', () => {
  console.log('SIGTERM received, shutting down gracefully');
  process.exit(0);
});

process.on('SIGINT', () => {
  console.log('SIGINT received, shutting down gracefully');
  process.exit(0);
});