import { useRouter } from "next/navigation";
import { useAppSelector } from "@/store/hooks";

export default function useRequireSignIn() {
  const signedIn = useAppSelector((state) => state.user.loginStatus);
  const router = useRouter();

  return function requireSignIn() {
    if (signedIn) return true;
    const { pathname, search, hash } = window.location;
    router.push("/msg/login?next=" + encodeURIComponent(pathname + search + hash));
    return false;
  };
}
