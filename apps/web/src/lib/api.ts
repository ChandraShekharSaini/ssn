import axios, { AxiosError } from "axios";

let csrfToken = "";
export const setCsrfToken = (t: string) => { csrfToken = t; };

const apiBase = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.replace(/\/$/, "") || "";
export const api = axios.create({ baseURL: `${apiBase}/api/v1`, withCredentials: true });

api.interceptors.request.use((config) => {
  if (csrfToken && config.method && config.method.toLowerCase() !== "get") {
    config.headers["X-CSRF-Token"] = csrfToken;
  }
  return config;
});

export class ApiError extends Error {
  status: number;
  fields: Record<string, string>;
  details: unknown;
  constructor(message: string, status: number, fields: Record<string, string> = {}, details?: unknown) {
    super(message);
    this.status = status;
    this.fields = fields;
    this.details = details;
  }
}

api.interceptors.response.use(
  (r) => r,
  (e: AxiosError<{ error?: { message: string; details?: { field: string; message: string }[] } }>) => {
    const err = e.response?.data?.error;
    const fields: Record<string, string> = {};
    if (Array.isArray(err?.details)) for (const d of err.details) fields[d.field] = d.message.replace(/^Value error, /, "");
    return Promise.reject(new ApiError(err?.message ?? "Network error. Please try again.", e.response?.status ?? 0, fields, err?.details));
  },
);

export async function get<T>(url: string, params?: object): Promise<T> {
  return (await api.get<{ data: T }>(url, { params })).data.data;
}
