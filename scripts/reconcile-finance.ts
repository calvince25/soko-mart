import { drizzle } from "drizzle-orm/mysql2";
import { sql } from "drizzle-orm";

const db = drizzle(process.env.DATABASE_URL!);
const queries: Record<string, string> = {
  unbalanced: "SELECT COUNT(*) AS n FROM (SELECT t.id FROM finance_transactions t JOIN finance_entries e ON e.transactionId=t.id GROUP BY t.id HAVING SUM(e.debitMinor)<>SUM(e.creditMinor)) x",
  missingPayments: 'SELECT COUNT(*) AS n FROM orders o JOIN payment_attempts p ON p.id=o.paymentAttemptId AND p.status="successful" LEFT JOIN finance_transactions t ON t.referenceType="order" AND t.referenceId=o.id AND t.eventType="order.payment_recognized" WHERE o.paymentStatus="paid" AND t.id IS NULL',
  missingRefunds: 'SELECT COUNT(*) AS n FROM refunds r LEFT JOIN finance_transactions t ON t.referenceType="refund" AND t.referenceId=r.id AND t.eventType="refund.recognized" WHERE r.status="successful" AND t.id IS NULL',
  inconsistentPayouts: 'SELECT COUNT(*) AS n FROM seller_payouts p JOIN seller_settlements s ON s.id=p.settlementId WHERE p.status="confirmed" AND s.status<>"completed"',
  duplicateIdempotency: "SELECT COUNT(*) AS n FROM (SELECT idempotencyKey FROM finance_transactions GROUP BY idempotencyKey HAVING COUNT(*)>1) x",
};

async function main() {
  for (const [name, query] of Object.entries(queries)) {
    const [rows] = await db.execute(sql.raw(query));
    console.log(`${name}: ${JSON.stringify(rows)}`);
  }
}

main().catch((error) => { console.error(error); process.exitCode = 1; });
