/** Errors that mean the database did not answer, as opposed to the request being wrong. */
const TRANSIENT = /P1001|P1002|P1008|P1017|P2024|Can't reach database server|Server has closed the connection|Connection terminated|ECONNRESET|ETIMEDOUT/;

export function isTransient(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  const code = (error as { code?: string; errorCode?: string }).code ?? (error as { errorCode?: string }).errorCode ?? "";
  return TRANSIENT.test(`${code} ${error.message}`);
}

/** Tries a read again when a sleeping database or a dropped connection gets in the way. Never use it for writes. */
export async function retryRead<T>(read: () => Promise<T>, waits: number[] = [500, 1500]): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await read();
    } catch (error) {
      if (attempt >= waits.length || !isTransient(error)) throw error;
      console.warn(`Database read failed, trying again: ${(error as Error).message.split("\n").pop()}`);
      await new Promise((resolve) => setTimeout(resolve, waits[attempt]));
    }
  }
}
