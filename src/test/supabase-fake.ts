/**
 * Minimal stand-in for a Supabase query builder in unit tests. Every chained
 * method returns the same builder and records its call; awaiting the builder
 * (or calling single/maybeSingle) resolves to `result`.
 */
export type RecordedCall = [method: string, args: unknown[]];

export function fakeQuery<T>(result: T) {
  const calls: RecordedCall[] = [];
  const builder: unknown = new Proxy(
    {},
    {
      get(_target, property) {
        if (property === "then") {
          return (
            resolve: (value: T) => unknown,
            reject: (reason: unknown) => unknown,
          ) => Promise.resolve(result).then(resolve, reject);
        }
        return (...args: unknown[]) => {
          calls.push([String(property), args]);
          return builder;
        };
      },
    },
  );
  return {
    query: builder,
    calls,
    called: (method: string) => calls.some(([name]) => name === method),
    args: (method: string) => calls.find(([name]) => name === method)?.[1],
  };
}

export function formData(fields: Record<string, string>) {
  const data = new FormData();
  for (const [key, value] of Object.entries(fields)) data.set(key, value);
  return data;
}

export const UUID = "123e4567-e89b-42d3-a456-426614174000";
export const OTHER_UUID = "223e4567-e89b-42d3-a456-426614174001";
