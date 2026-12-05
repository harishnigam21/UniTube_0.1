import { useState, useCallback, useRef } from "react";
import { apiRequest, type ApiResult } from "../apiClient";
import { useAppDispatch, useAppSelector } from "../store/hooks";
import { useNavigate } from "../navigation";
import { changeLoginStatus } from "../store/Slices/userSlice";

export default function useApi() {
  const [data, setData] = useState<unknown>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<number | null>(null);
  const pending = useRef(0);
  const navigate = useNavigate();
  const dispatch = useAppDispatch();
  const signedIn = useAppSelector((state) => state.user.loginStatus);

  const sendRequest = useCallback(async <T = any>(
    url: string,
    method = "GET",
    body: unknown = null,
    customHeaders: HeadersInit = {},
    redirect = true,
  ): Promise<ApiResult<T>> => {
    pending.current += 1;
    setLoading(true);
    setError(null);
    setStatus(null);
    try {
      const result = await apiRequest<T>(url, method, body, customHeaders, signedIn);
      setStatus(result.status);
      if (result.success) {
        setData(result.data);
        return result;
      }
      setError(result.error);
      const authFailure = result.code === "SESSION_EXPIRED" || result.code === "INVALID_ACCESS_TOKEN";
      if (authFailure && !localStorage.getItem("acTk")) dispatch(changeLoginStatus({ status: false }));
      if (redirect && !(authFailure && localStorage.getItem("acTk"))) {
        const route = result.status === 401 ? "/msg/login"
          : result.status === 404 || result.status === 417 ? "/msg/not-found"
          : result.status >= 500 && method === "GET" ? "/msg/server-error"
          : null;
        if (route) {
          const next = window.location.pathname + window.location.search + window.location.hash;
          navigate(route + "?next=" + encodeURIComponent(next), { replace: true });
        }
      }
      return result;
    } finally {
      pending.current -= 1;
      if (!pending.current) setLoading(false);
    }
  }, [dispatch, navigate, signedIn]);

  return { data, loading, error, status, sendRequest };
}
