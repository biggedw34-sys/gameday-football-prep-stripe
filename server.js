import express from 'express';
import cors from 'cors';
import Stripe from 'stripe';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';

dotenv.config();

const app = express();
app.use(cors());
app.use(express.json());

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const webRoot = path.join(__dirname, '..');

const stripeSecret = process.env.STRIPE_SECRET_KEY;
if (!stripeSecret) {
  console.error('Missing STRIPE_SECRET_KEY in server/.env');
  process.exit(1);
}
const stripe = new Stripe(stripeSecret, { apiVersion: '2024-06-20' });

app.use(express.static(webRoot));

app.post('/create-checkout-session', async (req, res) => {
  try {
    const { items } = req.body || {};
    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ error: 'No items selected.' });
    }

    // Build line items
    const lineItems = items.map(item => ({
      price_data: {
        currency: 'usd',
        product_data: { name: item.name },
        unit_amount: Math.round(Number(item.price) * 100),
      },
      quantity: Number(item.quantity || 1),
    }));

    // Add 7% sales tax as its own line item (simple approach).
    // Better long-term: use Stripe Tax or tax_rates, depending on your needs.
    const subtotal = items.reduce((sum, i) => sum + Number(i.price) * Number(i.quantity || 1), 0);
    const tax = Math.round(subtotal * 0.07 * 100) / 100; // dollars
    if (tax > 0) {
      lineItems.push({
        price_data: {
          currency: 'usd',
          product_data: { name: 'Sales Tax (7%)' },
          unit_amount: Math.round(tax * 100),
        },
        quantity: 1,
      });
    }

    const baseUrl = process.env.PUBLIC_BASE_URL || 'http://localhost:5500';

    const session = await stripe.checkout.sessions.create({
      mode: 'payment',
      payment_method_types: ['card'],
      line_items: lineItems,
      success_url: `${baseUrl}/thank-you.html`,
      cancel_url: `${baseUrl}/contact.html`,
    });

    res.json({ url: session.url });
  } catch (err) {
    res.status(500).json({ error: err.message || 'Server error' });
  }
});

const port = process.env.PORT || 4242;
app.listen(port, () => console.log(`Stripe server running on http://localhost:${port}`));
