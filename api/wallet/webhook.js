import { sql } from "../../lib/server.js";
import { paystack, credit, validSignature } from "../../lib/money.js";

export async function POST(request) {
  const key = process.env.PAYSTACK_SECRET_KEY;
  const raw = await request.text();
  if (!key || !validSignature(raw, request.headers.get("x-paystack-signature"), key)) {
    return new Response("Invalid signature", { status: 401 });
  }
  try {
    const event = JSON.parse(raw);
    if (event.event === "charge.success") {
      // Ask Paystack again before crediting.
      await credit(sql(), await paystack("/transaction/verify/" + encodeURIComponent(event.data.reference)));
    }
    return new Response("ok");
  } catch (error) {
    console.error("Webhook error:", error);
    return new Response("error", { status: 500 });
  }
}
