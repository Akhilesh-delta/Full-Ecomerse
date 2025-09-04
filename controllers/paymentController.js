const stripe = require('stripe')(process.env.STRIPE_SECRET_KEY);
const Order = require('../models/Order');
const pool = require('../config/database');

// @desc    Create payment intent
// @route   POST /api/payments/create-intent
// @access  Private
const createPaymentIntent = async (req, res, next) => {
  try {
    const { order_id, payment_method_id } = req.body;

    // Get order details
    const order = await Order.findById(order_id);
    if (!order) {
      return res.status(404).json({
        success: false,
        message: 'Order not found'
      });
    }

    // Check ownership
    if (order.user_id !== req.user.id) {
      return res.status(403).json({
        success: false,
        message: 'Not authorized to process payment for this order'
      });
    }

    // Check if order is already paid
    if (order.payment_status === 'paid') {
      return res.status(400).json({
        success: false,
        message: 'Order is already paid'
      });
    }

    // Create payment intent
    const paymentIntent = await stripe.paymentIntents.create({
      amount: Math.round(order.total_amount * 100), // Convert to cents
      currency: order.currency.toLowerCase(),
      payment_method: payment_method_id,
      confirmation_method: 'manual',
      confirm: true,
      metadata: {
        order_id: order.id.toString(),
        order_number: order.order_number,
        user_id: req.user.id.toString()
      }
    });

    // Save payment transaction
    await pool.execute(
      `INSERT INTO payment_transactions (order_id, transaction_id, payment_method, amount, currency, status, gateway_response)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        order.id,
        paymentIntent.id,
        'stripe',
        order.total_amount,
        order.currency,
        paymentIntent.status === 'succeeded' ? 'completed' : 'pending',
        JSON.stringify(paymentIntent)
      ]
    );

    // Update order payment status if payment succeeded
    if (paymentIntent.status === 'succeeded') {
      await order.updateStatus(order.status, { payment_status: 'paid' });
    }

    res.status(200).json({
      success: true,
      data: {
        payment_intent: {
          id: paymentIntent.id,
          status: paymentIntent.status,
          client_secret: paymentIntent.client_secret,
          requires_action: paymentIntent.status === 'requires_action',
          next_action: paymentIntent.next_action
        }
      }
    });
  } catch (error) {
    if (error.type === 'StripeCardError') {
      return res.status(400).json({
        success: false,
        message: error.message,
        error_code: error.code
      });
    }
    next(error);
  }
};

// @desc    Confirm payment intent
// @route   POST /api/payments/confirm-intent
// @access  Private
const confirmPaymentIntent = async (req, res, next) => {
  try {
    const { payment_intent_id } = req.body;

    // Retrieve payment intent
    const paymentIntent = await stripe.paymentIntents.retrieve(payment_intent_id);

    if (!paymentIntent) {
      return res.status(404).json({
        success: false,
        message: 'Payment intent not found'
      });
    }

    // Verify ownership
    const orderId = parseInt(paymentIntent.metadata.order_id);
    const order = await Order.findById(orderId);
    
    if (!order || order.user_id !== req.user.id) {
      return res.status(403).json({
        success: false,
        message: 'Not authorized'
      });
    }

    // Confirm payment intent if needed
    let confirmedPaymentIntent = paymentIntent;
    if (paymentIntent.status === 'requires_confirmation') {
      confirmedPaymentIntent = await stripe.paymentIntents.confirm(payment_intent_id);
    }

    // Update payment transaction
    await pool.execute(
      `UPDATE payment_transactions 
       SET status = ?, gateway_response = ?, updated_at = CURRENT_TIMESTAMP 
       WHERE transaction_id = ?`,
      [
        confirmedPaymentIntent.status === 'succeeded' ? 'completed' : 'failed',
        JSON.stringify(confirmedPaymentIntent),
        payment_intent_id
      ]
    );

    // Update order payment status
    if (confirmedPaymentIntent.status === 'succeeded') {
      await order.updateStatus('confirmed', { payment_status: 'paid' });
    } else if (confirmedPaymentIntent.status === 'payment_failed') {
      await order.updateStatus(order.status, { payment_status: 'failed' });
    }

    res.status(200).json({
      success: true,
      data: {
        payment_intent: {
          id: confirmedPaymentIntent.id,
          status: confirmedPaymentIntent.status,
          requires_action: confirmedPaymentIntent.status === 'requires_action',
          next_action: confirmedPaymentIntent.next_action
        }
      }
    });
  } catch (error) {
    if (error.type === 'StripeCardError') {
      return res.status(400).json({
        success: false,
        message: error.message,
        error_code: error.code
      });
    }
    next(error);
  }
};

// @desc    Process refund
// @route   POST /api/payments/refund
// @access  Private (Admin)
const processRefund = async (req, res, next) => {
  try {
    const { order_id, amount, reason } = req.body;

    // Get order and payment transaction
    const order = await Order.findById(order_id);
    if (!order) {
      return res.status(404).json({
        success: false,
        message: 'Order not found'
      });
    }

    if (order.payment_status !== 'paid') {
      return res.status(400).json({
        success: false,
        message: 'Order is not paid, cannot process refund'
      });
    }

    // Get payment transaction
    const [transactions] = await pool.execute(
      'SELECT * FROM payment_transactions WHERE order_id = ? AND status = "completed" ORDER BY created_at DESC LIMIT 1',
      [order_id]
    );

    if (transactions.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'No successful payment transaction found for this order'
      });
    }

    const transaction = transactions[0];
    const refundAmount = amount || order.total_amount;

    // Create refund in Stripe
    const refund = await stripe.refunds.create({
      payment_intent: transaction.transaction_id,
      amount: Math.round(refundAmount * 100), // Convert to cents
      reason: reason || 'requested_by_customer',
      metadata: {
        order_id: order.id.toString(),
        order_number: order.order_number,
        refunded_by: req.user.id.toString()
      }
    });

    // Save refund transaction
    await pool.execute(
      `INSERT INTO payment_transactions (order_id, transaction_id, payment_method, amount, currency, status, gateway_response)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        order.id,
        refund.id,
        'stripe_refund',
        -refundAmount, // Negative amount for refund
        order.currency,
        refund.status === 'succeeded' ? 'completed' : 'pending',
        JSON.stringify(refund)
      ]
    );

    // Update order status
    const newPaymentStatus = refundAmount >= order.total_amount ? 'refunded' : 'paid';
    const newOrderStatus = refundAmount >= order.total_amount ? 'refunded' : order.status;
    
    await order.updateStatus(newOrderStatus, { 
      payment_status: newPaymentStatus,
      notes: `${order.notes || ''}\nRefund processed: $${refundAmount} - ${reason || 'No reason provided'}`
    });

    res.status(200).json({
      success: true,
      message: 'Refund processed successfully',
      data: {
        refund: {
          id: refund.id,
          amount: refundAmount,
          status: refund.status,
          reason: refund.reason
        }
      }
    });
  } catch (error) {
    if (error.type === 'StripeInvalidRequestError') {
      return res.status(400).json({
        success: false,
        message: error.message
      });
    }
    next(error);
  }
};

// @desc    Get payment methods
// @route   GET /api/payments/methods
// @access  Private
const getPaymentMethods = async (req, res, next) => {
  try {
    // Get user's saved payment methods from Stripe
    const customers = await stripe.customers.list({
      email: req.user.email,
      limit: 1
    });

    let paymentMethods = [];
    
    if (customers.data.length > 0) {
      const customer = customers.data[0];
      const methods = await stripe.paymentMethods.list({
        customer: customer.id,
        type: 'card'
      });
      
      paymentMethods = methods.data.map(method => ({
        id: method.id,
        type: method.type,
        card: {
          brand: method.card.brand,
          last4: method.card.last4,
          exp_month: method.card.exp_month,
          exp_year: method.card.exp_year
        }
      }));
    }

    res.status(200).json({
      success: true,
      data: { payment_methods: paymentMethods }
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Save payment method
// @route   POST /api/payments/save-method
// @access  Private
const savePaymentMethod = async (req, res, next) => {
  try {
    const { payment_method_id } = req.body;

    // Get or create Stripe customer
    let customers = await stripe.customers.list({
      email: req.user.email,
      limit: 1
    });

    let customer;
    if (customers.data.length === 0) {
      customer = await stripe.customers.create({
        email: req.user.email,
        name: `${req.user.first_name} ${req.user.last_name}`,
        metadata: {
          user_id: req.user.id.toString()
        }
      });
    } else {
      customer = customers.data[0];
    }

    // Attach payment method to customer
    await stripe.paymentMethods.attach(payment_method_id, {
      customer: customer.id
    });

    res.status(200).json({
      success: true,
      message: 'Payment method saved successfully'
    });
  } catch (error) {
    if (error.type === 'StripeInvalidRequestError') {
      return res.status(400).json({
        success: false,
        message: error.message
      });
    }
    next(error);
  }
};

// @desc    Delete payment method
// @route   DELETE /api/payments/methods/:methodId
// @access  Private
const deletePaymentMethod = async (req, res, next) => {
  try {
    const { methodId } = req.params;

    // Verify ownership by checking if payment method belongs to user's customer
    const paymentMethod = await stripe.paymentMethods.retrieve(methodId);
    
    if (!paymentMethod.customer) {
      return res.status(400).json({
        success: false,
        message: 'Payment method is not attached to any customer'
      });
    }

    const customer = await stripe.customers.retrieve(paymentMethod.customer);
    
    if (customer.email !== req.user.email) {
      return res.status(403).json({
        success: false,
        message: 'Not authorized to delete this payment method'
      });
    }

    // Detach payment method
    await stripe.paymentMethods.detach(methodId);

    res.status(200).json({
      success: true,
      message: 'Payment method deleted successfully'
    });
  } catch (error) {
    if (error.type === 'StripeInvalidRequestError') {
      return res.status(400).json({
        success: false,
        message: error.message
      });
    }
    next(error);
  }
};

// @desc    Webhook handler for Stripe events
// @route   POST /api/payments/webhook
// @access  Public (Stripe webhook)
const handleWebhook = async (req, res, next) => {
  const sig = req.headers['stripe-signature'];
  let event;

  try {
    event = stripe.webhooks.constructEvent(req.body, sig, process.env.STRIPE_WEBHOOK_SECRET);
  } catch (err) {
    console.error('Webhook signature verification failed:', err.message);
    return res.status(400).send(`Webhook Error: ${err.message}`);
  }

  try {
    // Handle the event
    switch (event.type) {
      case 'payment_intent.succeeded':
        await handlePaymentIntentSucceeded(event.data.object);
        break;
      case 'payment_intent.payment_failed':
        await handlePaymentIntentFailed(event.data.object);
        break;
      case 'charge.dispute.created':
        await handleChargeDispute(event.data.object);
        break;
      default:
        console.log(`Unhandled event type ${event.type}`);
    }

    res.json({ received: true });
  } catch (error) {
    console.error('Webhook handler error:', error);
    res.status(500).json({ error: 'Webhook handler failed' });
  }
};

// Helper function to handle successful payment
const handlePaymentIntentSucceeded = async (paymentIntent) => {
  const orderId = parseInt(paymentIntent.metadata.order_id);
  
  if (orderId) {
    const order = await Order.findById(orderId);
    if (order && order.payment_status !== 'paid') {
      await order.updateStatus('confirmed', { payment_status: 'paid' });
      
      // Update payment transaction status
      await pool.execute(
        'UPDATE payment_transactions SET status = "completed", updated_at = CURRENT_TIMESTAMP WHERE transaction_id = ?',
        [paymentIntent.id]
      );
    }
  }
};

// Helper function to handle failed payment
const handlePaymentIntentFailed = async (paymentIntent) => {
  const orderId = parseInt(paymentIntent.metadata.order_id);
  
  if (orderId) {
    const order = await Order.findById(orderId);
    if (order) {
      await order.updateStatus(order.status, { payment_status: 'failed' });
      
      // Update payment transaction status
      await pool.execute(
        'UPDATE payment_transactions SET status = "failed", updated_at = CURRENT_TIMESTAMP WHERE transaction_id = ?',
        [paymentIntent.id]
      );
    }
  }
};

// Helper function to handle charge disputes
const handleChargeDispute = async (dispute) => {
  // Log dispute for manual review
  console.log('Charge dispute created:', dispute);
  
  // You might want to send notifications to admins here
  // or update order status to indicate dispute
};

// @desc    Get payment history
// @route   GET /api/payments/history
// @access  Private
const getPaymentHistory = async (req, res, next) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 10;
    const offset = (page - 1) * limit;

    // Get user's payment transactions
    const [rows] = await pool.execute(
      `SELECT pt.*, o.order_number, o.status as order_status
       FROM payment_transactions pt
       JOIN orders o ON pt.order_id = o.id
       WHERE o.user_id = ?
       ORDER BY pt.created_at DESC
       LIMIT ? OFFSET ?`,
      [req.user.id, limit, offset]
    );

    // Get total count
    const [countRows] = await pool.execute(
      `SELECT COUNT(*) as total
       FROM payment_transactions pt
       JOIN orders o ON pt.order_id = o.id
       WHERE o.user_id = ?`,
      [req.user.id]
    );

    const total = countRows[0].total;

    res.status(200).json({
      success: true,
      data: rows,
      pagination: {
        page,
        limit,
        total,
        pages: Math.ceil(total / limit)
      }
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  createPaymentIntent,
  confirmPaymentIntent,
  processRefund,
  getPaymentMethods,
  savePaymentMethod,
  deletePaymentMethod,
  handleWebhook,
  getPaymentHistory
};
