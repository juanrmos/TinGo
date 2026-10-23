// Structural query boundary shared by the PostgreSQL adapters.
export interface PostgresDatabase {
  query(sql: string, values: unknown[]): Promise<{ rows: Record<string, unknown>[] }>;
}
