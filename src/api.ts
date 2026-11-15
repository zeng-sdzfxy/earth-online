export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}
export async function api<T>(
  path: string,
  body?: unknown,
  method?: "GET" | "POST" | "PATCH" | "DELETE" | "PUT",
): Promise<T> {
  const requestMethod = method ?? (body === undefined ? "GET" : "POST");
  const response = await fetch(`/api${path}`, {
    credentials: "same-origin",
    headers: body === undefined ? {} : { "Content-Type": "application/json" },
    ...(requestMethod === "GET" && body === undefined
      ? {}
      : {
          method: requestMethod,
          ...(body === undefined ? {} : { body: JSON.stringify(body) }),
        }),
  });
  const result = await response.json();
  if (!response.ok)
    throw new ApiError(result.error ?? "请求失败，请稍后重试", response.status);
  return result as T;
}
