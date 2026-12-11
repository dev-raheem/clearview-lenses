import { config } from "dotenv";

// Tests always run against the isolated test database and storage folder from .env.test.
config({ path: ".env.test", override: true, quiet: true });
process.env.RAZORPAY_KEY_ID ??= "rzp_test_dummykey";
process.env.RAZORPAY_KEY_SECRET ??= "test_key_secret_0123456789";
process.env.RAZORPAY_WEBHOOK_SECRET ??= "test_webhook_secret_0123456789";
process.env.CRON_SECRET ??= "test-cron-secret-0123456789";
