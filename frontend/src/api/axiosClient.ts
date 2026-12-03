import axios, {
  type AxiosError,
  type AxiosResponse,
  type InternalAxiosRequestConfig,
} from 'axios';

const API_BASE_URL = import.meta.env.VITE_API_URL || '/api/v1';

export const TOKEN_KEYS = {
  ACCESS: 'pfm_access_token',
  REFRESH: 'pfm_refresh_token',
} as const;

interface ApiEnvelope<T> {
  code: number;
  message: string;
  data: T;
}

interface RetryableRequestConfig extends InternalAxiosRequestConfig {
  _retry?: boolean;
}

const axiosClient = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
  timeout: 15000,
});

axiosClient.interceptors.request.use((config) => {
  const token = localStorage.getItem(TOKEN_KEYS.ACCESS);
  if (token && config.headers) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

let refreshPromise: Promise<string | null> | null = null;

async function refreshAccessToken(): Promise<string | null> {
  const refreshToken = localStorage.getItem(TOKEN_KEYS.REFRESH);
  if (!refreshToken) {
    return null;
  }

  try {
    const response = await axios.post<
      ApiEnvelope<{ accessToken: string; refreshToken: string }>
    >(`${API_BASE_URL}/auth/refresh`, { refreshToken });

    const tokens = response.data?.data;
    if (tokens?.accessToken && tokens?.refreshToken) {
      localStorage.setItem(TOKEN_KEYS.ACCESS, tokens.accessToken);
      localStorage.setItem(TOKEN_KEYS.REFRESH, tokens.refreshToken);
      return tokens.accessToken;
    }
    return null;
  } catch {
    localStorage.removeItem(TOKEN_KEYS.ACCESS);
    localStorage.removeItem(TOKEN_KEYS.REFRESH);
    return null;
  }
}

axiosClient.interceptors.response.use(
  (response: AxiosResponse) => {
    if (response.config.responseType === 'blob') {
      return response;
    }
    const envelope = response.data as ApiEnvelope<unknown>;
    if (envelope && typeof envelope === 'object' && 'data' in envelope) {
      return envelope.data as unknown as AxiosResponse;
    }
    return response.data;
  },
  async (error: AxiosError) => {
    const originalRequest = error.config as RetryableRequestConfig | undefined;
    const status = error.response?.status;
    const url = originalRequest?.url ?? '';

    const isAuthEndpoint =
      url.includes('/auth/login') ||
      url.includes('/auth/register') ||
      url.includes('/auth/refresh');

    if (
      status === 401 &&
      originalRequest &&
      !originalRequest._retry &&
      !isAuthEndpoint
    ) {
      originalRequest._retry = true;

      if (!refreshPromise) {
        refreshPromise = refreshAccessToken().finally(() => {
          refreshPromise = null;
        });
      }

      const newAccessToken = await refreshPromise;
      if (newAccessToken) {
        originalRequest.headers.Authorization = `Bearer ${newAccessToken}`;
        return axiosClient(originalRequest);
      }

      window.dispatchEvent(new CustomEvent('pfm:auth-expired'));
    }

    return Promise.reject(error);
  },
);

export default axiosClient;
