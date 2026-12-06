import { redirect } from "next/navigation";

export function pageRequestError(status: number, destination: string): never {
  const route = status === 401 ? "/msg/login"
    : status === 404 || status === 417 || status === 422 ? "/msg/not-found"
    : "/msg/server-error";
  redirect(route + "?next=" + encodeURIComponent(destination));
}
