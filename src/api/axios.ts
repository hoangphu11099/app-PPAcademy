import AsyncStorage from "@react-native-async-storage/async-storage";
import axios from "axios";
import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";

import { env } from "../config/env";

const apiClient = axios.create({
  baseURL: env.apiBaseUrl,
  timeout: 15000,
  headers: {
    "Content-Type": "application/json",
  },
});

let memoryToken: string | null | undefined;
let authFailureHandler: ((kind: "expired" | "password-change") => void) | null = null;
export function setAuthFailureHandler(handler: typeof authFailureHandler) { authFailureHandler = handler; }

export function setApiToken(token: string | null) {
  memoryToken = token;
}

export function getApiToken() {
  return memoryToken ?? null;
}

async function resolveToken(): Promise<string | null> {
  if (memoryToken !== undefined) return memoryToken;
  try {
    let token: string | null;
    if (Platform.OS === "web") {
      token = (await AsyncStorage.getItem("jwt_token")) || (await AsyncStorage.getItem("authToken"));
    } else {
      token = await SecureStore.getItemAsync("jwt_token");
      if (!token) {
        token = (await AsyncStorage.getItem("authToken")) || (await AsyncStorage.getItem("jwt_token"));
        if (token) await SecureStore.setItemAsync("jwt_token", token);
      }
      await AsyncStorage.multiRemove(["authToken", "jwt_token"]);
    }
    if (memoryToken === undefined) memoryToken = token;
    return memoryToken;
  } catch {
    return null;
  }
}

apiClient.interceptors.request.use(async (config) => {
  if (
    config.url &&
    !config.url.startsWith("http") &&
    !config.url.startsWith("/")
  ) {
    config.url = `/${config.url}`;
  }
  if (/^(https?:)?\/\//i.test(config.url || "") || config.baseURL !== env.apiBaseUrl) {
    throw new Error("Only requests to the configured API are allowed");
  }
  const token = await resolveToken();
  if (token) {
    config.headers = config.headers ?? {};
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

apiClient.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error?.response?.status;
    const method = String(error?.config?.method || "get").toUpperCase();
    const requestToken = String(error?.config?.headers?.Authorization || "");
    if (requestToken && requestToken === `Bearer ${memoryToken}` && error?.config?.url !== "/login" && error?.config?.url !== "/logout") {
      if (status === 401) { memoryToken = null; authFailureHandler?.("expired"); }
      else if (status === 403 && error?.response?.data?.code === "PASSWORD_CHANGE_REQUIRED") authFailureHandler?.("password-change");
    }
    if (status === 404 && method === "GET") {
      return Promise.resolve({
        data: error?.response?.data ?? { data: [] },
        status: 404,
        statusText: "Not Found",
        headers: error?.response?.headers ?? {},
        config: error.config,
        request: error.request,
      });
    }
    return Promise.reject(error);
  },
);

export default apiClient;
