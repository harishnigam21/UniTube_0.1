"use client";

import Link from "next/link";
import Brand from "@/component/common/Brand";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Clapperboard, Compass, House, Menu, Moon, Plus, Search, Sun, UserRound, X } from "lucide-react";
import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { PageContext, type ScreenSize, type SidebarState } from "./navigation";
import { useAppDispatch, useAppSelector } from "./store/hooks";
import { changeLoginStatus } from "./store/Slices/userSlice";
import useApi from "./hooks/Api";

const sections = [
  { href: "/", label: "Home", icon: House, type: null },
  { href: "/?type=short", label: "Shorts", icon: Clapperboard, type: "short" },
  { href: "/?type=podcast", label: "Podcasts", icon: Compass, type: "podcast" },
];

export default function App({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const params = useSearchParams();
  const { sendRequest } = useApi();
  const dispatch = useAppDispatch();
  const signedIn = useAppSelector((state) => state.user.loginStatus);
  const user = useAppSelector((state) => state.user.userInfo);
  const [screenSize, setScreenSize] = useState<ScreenSize>({ width: 0, height: 0 });
  const [sidebar, setSidebarToggle] = useState<SidebarState>({ status: true, type: "type1" });
  const [navOverride, setNavOverride] = useState<{ path: string; open: boolean }>();
  const [showCategory, setShowCategory] = useState(false);
  const [message, handleNewMessage] = useState("");
  const [theme, setTheme] = useState<"light" | "dark">();
  const [search, setSearch] = useState(params.get("q") ?? "");
  const navOpen = navOverride?.path === pathname
    ? navOverride.open
    : sidebar.status && screenSize.width >= 900;
  const type = params.get("type");
  const categories = useAppSelector((state) => state.videos.itemsCategories);

  useEffect(() => {
    const resize = () => setScreenSize({ width: window.innerWidth, height: window.innerHeight });
    resize();
    window.addEventListener("resize", resize);
    const saved = window.localStorage.getItem("theme");
    if (saved === "light" || saved === "dark") setTheme(saved);
    return () => window.removeEventListener("resize", resize);
  }, []);

  useEffect(() => {
    if (theme) {
      document.documentElement.classList.toggle("dark", theme === "dark");
      document.documentElement.classList.toggle("light", theme === "light");
      window.localStorage.setItem("theme", theme);
    }
  }, [theme]);

  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(() => handleNewMessage(""), 3000);
    return () => clearTimeout(timer);
  }, [message]);

  useEffect(() => setSearch(params.get("q") ?? ""), [params]);

  function submitSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = search.trim();
    router.push(value ? "/?q=" + encodeURIComponent(value) : "/");
  }

  async function signOut() {
    const result = await sendRequest("logout", "POST", null, {}, false);
    if (!result.success && result.status !== 401) {
      handleNewMessage(result.error ?? "Could not sign out.");
      return;
    }
    window.localStorage.removeItem("acTk");
    dispatch(changeLoginStatus({ status: false }));
    window.location.replace("/login");
  }

  return (
    <PageContext.Provider value={{ screenSize, setSidebarToggle, setShowCategory, handleNewMessage }}>
      <header className="app-header">
        <div className="app-brand">
          <button type="button" className="icon-button" aria-label={navOpen ? "Close navigation" : "Open navigation"} aria-expanded={navOpen} aria-controls="main-navigation" onClick={() => setNavOverride({ path: pathname, open: !navOpen })}><Menu size={21} /></button>
          <Brand />
        </div>
        <form className="app-search" role="search" onSubmit={submitSearch}>
          <input aria-label="Search videos" placeholder="Search videos" value={search} onChange={(event) => setSearch(event.target.value)} />
          {search && <button type="button" aria-label="Clear search" onClick={() => { setSearch(""); if (params.has("q")) router.push("/"); }}><X size={17} /></button>}
          <button type="submit" aria-label="Search"><Search size={20} /></button>
        </form>
        <div className="header-actions">
          <button className="icon-button theme-toggle" aria-label="Toggle color theme" onClick={() => setTheme((current) => (current ?? (window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light")) === "dark" ? "light" : "dark")}><Sun className="theme-sun" size={19} /><Moon className="theme-moon" size={19} /></button>
          {signedIn ? <>
            <Link href="/post/create" className="action-button" aria-label="Create a post"><Plus size={19} /><span>Create</span></Link>
            <details className="account-menu">
              <summary className="avatar" aria-label="Account menu">{user.firstname?.[0]?.toUpperCase() || <UserRound size={18} />}</summary>
              <div><Link href="/channel/view">My channels</Link><Link href="/channel/create">Create channel</Link><button onClick={signOut}>Sign out</button></div>
            </details>
          </> : <Link href="/login" className="action-button"><UserRound size={18} /><span>Sign in</span></Link>}
        </div>
      </header>
      <div className="app-body" data-nav-open={navOpen}>
        {navOpen && <button type="button" className="nav-scrim" aria-label="Close navigation" onClick={() => setNavOverride({ path: pathname, open: false })} />}
        <aside className="app-nav" id="main-navigation" hidden={!navOpen}>
          <nav aria-label="Browse">
            {sections.map(({ href, label, icon: Icon, type: sectionType }) => (
              <Link key={href} href={href} aria-current={pathname === "/" && type === sectionType ? "page" : undefined} onClick={() => setNavOverride(undefined)}><Icon size={20} />{label}</Link>
            ))}
            {signedIn && <Link href="/channel/view" aria-current={pathname === "/channel/view" ? "page" : undefined}><UserRound size={20} />My channels</Link>}
          </nav>
        </aside>
        <main className="app-content">
          {showCategory && pathname === "/" && categories.length > 0 && <nav className="category-strip" aria-label="Video categories">
            {categories.map((category) => {
              const next = new URLSearchParams(params.toString());
              next.delete("cursor");
              if (category === "All") next.delete("category"); else next.set("category", category);
              const active = (params.get("category") ?? "All") === category;
              return <Link key={category} href={next.size ? "/?" + next : "/"} aria-current={active ? "page" : undefined}>{category}</Link>;
            })}
          </nav>}
          {children}
        </main>
      </div>
      {message && <p className="app-toast" role="status">{message}</p>}
    </PageContext.Provider>
  );
}
