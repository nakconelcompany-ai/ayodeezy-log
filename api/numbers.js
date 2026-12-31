import { verifySession, sql, json, errorResponse } from "../lib/server.js";
import { fivesim, stock, buy, cancel, orders } from "../lib/numbers.js";

export default async function handler(req, res) {
  try {
    const user = await verifySession(req);
    const db = sql();
    if (req.method === "GET" && req.query.product) {
      const offers = await stock(fivesim, String(req.query.product));
      return json(res, 200, { offers: offers.map(({ country, count, priceKobo }) => ({ country, count, priceKobo })) });
    }
    if (req.method === "POST") {
      const body = req.body || {};
      if (body.action === "cancel") await cancel(db, fivesim, user.uid, Number(body.id) || 0);
      else await buy(db, fivesim, user.uid, body);
    } else if (req.method !== "GET") return json(res, 405, { error: "Method not allowed" });
    return json(res, 200, { orders: await orders(db, fivesim, user.uid) });
  } catch (error) { return errorResponse(res, error); }
}
