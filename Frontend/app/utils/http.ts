import AsyncStorage from "@react-native-async-storage/async-storage";
import { getApiCandidates } from "../config/api";

// Must match the key AuthProvider uses when persisting the login token.
export const AUTH_TOKEN_KEY = "auth_token";

export type FetchResult = { res: Response; json: any; baseUrl: string };

/**
 * Calls the API trying each candidate base URL (LAN, emulator, cloud) in turn,
 * attaching the stored JWT as a Bearer token. FormData bodies keep their own
 * multipart Content-Type.
 */
export async function fetchJsonWithFallback(
  endpoint: string,
  options: RequestInit = {}
): Promise<FetchResult> {
  const token = await AsyncStorage.getItem(AUTH_TOKEN_KEY);
  const headers: Record<string, string> = { ...(options.headers as Record<string, string>) };
  if (token) headers.Authorization = `Bearer ${token}`;

  let lastError: unknown = null;
  for (const url of getApiCandidates(endpoint)) {
    try {
      const res = await fetch(url, { ...options, headers });
      const json = await res.json();
      return { res, json, baseUrl: url.slice(0, url.length - endpoint.length) };
    } catch (error) {
      lastError = error;
    }
  }
  throw lastError ?? new Error("Network request failed");
}
