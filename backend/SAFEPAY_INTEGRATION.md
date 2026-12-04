# Safepay Integration Guide (DineSync)

## 1. Safepay Sandbox Setup
1. Log in to the Safepay Sandbox Merchant Dashboard.
2. Copy your **API Key**, **Secret Key**, and **Webhook Secret**.
3. Keep `SAFEPAY_ENV=sandbox` until merchant approval is granted for production.

## 2. Required Environment Variables (`backend/.env`)
```env
SAFEPAY_ENV=sandbox
SAFEPAY_API_KEY=
SAFEPAY_SECRET_KEY=
SAFEPAY_WEBHOOK_SECRET=
SAFEPAY_RAAST_ENABLED=false
CUSTOMER_FRONTEND_URL=http://localhost:4000
```
> Never commit `.env` or expose secret keys in source code or logs.

## 3. Running the Backend
```bash
cd backend
npm run start:dev
```

## 4. Configuring the Webhook
1. Expose your local backend over HTTPS (e.g. `ngrok http 3001` or Cloudflare Tunnel).
2. In Safepay Dashboard → Webhooks, set the endpoint to:
   `https://<your-public-domain>/payments/webhook/safepay`
3. Subscribe to `payment.succeeded` and `payment.failed` events.

## 5. Testing Checkout & Payment Success/Failure
1. Open the customer frontend (`http://localhost:4000`) and place an order.
2. Go to `/payment`, select **Card (Safepay)**, and click Pay.
3. You will be redirected to Safepay's hosted sandbox checkout.
4. Complete or cancel the test card payment.
5. Safepay redirects back to `/payment/safepay-return`, which polls `GET /payments/:paymentId/status` until the webhook confirms `PAID`.

## 6. Verifying Order Updates
- `payments` table: `status = 'PAID'`, `paid_at` populated, `webhook_event_id` recorded.
- `orders` table: `is_paid = true`, `payment_method = 'safepay'`.
- Socket.IO `/orders` namespace emits `payment_confirmed` to `order-{orderId}` and `restaurant-{restaurantId}`.

## 7. Raast Availability Limitations
- Raast Dynamic QR is disabled by default (`SAFEPAY_RAAST_ENABLED=false`).
- Enable it only after Safepay activates Raast aggregator/merchant capabilities on your account.

## 8. Enabling Production Later
1. Obtain production credentials from Safepay.
2. Set `SAFEPAY_ENV=production` and update `SAFEPAY_API_KEY`, `SAFEPAY_SECRET_KEY`, and `SAFEPAY_WEBHOOK_SECRET`.
3. Ensure your webhook URL uses HTTPS.

## 9. Troubleshooting
- **401 Invalid webhook signature**: Verify `SAFEPAY_WEBHOOK_SECRET` matches the Safepay dashboard and `rawBody: true` is enabled in `backend/src/main.ts`.
- **409 Conflict on create**: An active `PENDING` payment already exists for that order.
