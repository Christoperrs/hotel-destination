import { getDatabase } from "@netlify/database";

// Module-scope client reused across invocations to avoid connection exhaustion.
export const db = getDatabase();

export interface TxClient {
  query: (text: string, values?: unknown[]) => Promise<{ rows: any[]; rowCount?: number | null }>;
  release: () => void;
}

export async function withTransaction<T>(fn: (client: TxClient) => Promise<T>): Promise<T> {
  const client = (await db.pool.connect()) as unknown as TxClient;
  try {
    await client.query("BEGIN");
    const result = await fn(client);
    await client.query("COMMIT");
    return result;
  } catch (err) {
    try {
      await client.query("ROLLBACK");
    } catch (rollbackErr) {
      console.error("Transaction rollback error:", rollbackErr);
    }
    throw err;
  } finally {
    client.release();
  }
}
