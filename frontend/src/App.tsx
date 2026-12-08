"use client";

import type { Notify, FeedbackTone } from "@/navigation";
import useMediaUpload from "@/hooks/useMediaUpload";
import UploadProgress from "@/component/common/UploadProgress";

import Link from "next/link";
import NotificationBell, { useNotificationInbox } from "@/component/common/NotificationBell";
import Brand from "@/component/common/Brand";
import CategoryBar from "@/component/common/CategoryBar";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  ChevronDown,
  Clapperboard,
  Clock,
  Compass,
  History,
  House,
  ListVideo,
  Menu,
  Moon,
  Plus,
  Search,
  Sun,
  ThumbsUp,
  Video,
  UserRound,
  X,
} from "lucide-react";
import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import { PageContext, type ScreenSize, type SidebarState } from "./navigation";
import { useAppDispatch, useAppSelector } from "./store/hooks";
import { changeLoginStatus, updatePicture } from "./store/Slices/userSlice";
import useApi from "./hooks/Api";
import { useOutsideClick } from "./hooks/useOutsideClick";
import ImageWithFallback from "@/component/common/ImageWithFallback";
import { mediaUrl } from "@/config";

const sections = [
  { href: "/", label: "Home", icon: House, type: null },
  { href: "/shorts", label: "Shorts", icon: Clapperboard, type: "short" },
  { href: "/?type=podcast", label: "Podcasts", icon: Compass, type: "podcast" },
];
const libraryLinks = [
  { href: "/library/history", label: "History", icon: History },
  { href: "/library/playlists", label: "Playlists", icon: ListVideo },
  { href: "/library/watch-later", label: "Watch later", icon: Clock },
  { href: "/library/liked", label: "Liked videos", icon: ThumbsUp },
  { href: "/library/videos", label: "Your videos", icon: Video },
  { href: "/channel/view", label: "Your channels", icon: UserRound },
];

export default function App({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const header = useRef<HTMLElement>(null);
  const menuButton = useRef<HTMLButtonElement>(null);
  const navigation = useRef<HTMLElement>(null);
  const profilePicture = useRef<HTMLInputElement>(null);
  const accountMenu = useRef<HTMLDetailsElement>(null);
  const router = useRouter();
  const params = useSearchParams();
  const { sendRequest } = useApi();
  const { progress, upload, clearProgress } = useMediaUpload();
  const [uploadingPicture, setUploadingPicture] = useState(false);
  const dispatch = useAppDispatch();
  const signedIn = useAppSelector((state) => state.user.loginStatus);
  const user = useAppSelector((state) => state.user.userInfo);
  const [screenSize, setScreenSize] = useState<ScreenSize>({
    width: 0,
    height: 0,
  });
  const [sidebar, setSidebarToggle] = useState<SidebarState>({
    status: true,
    type: "type1",
  });
  const [navOverride, setNavOverride] = useState<{
    path: string;
    open: boolean;
  }>();
  const [hideHeader, setHideHeader] = useState(false);
  const [sidebarCompacted, setSidebarCompacted] = useState(false);
  const [showCategory, setShowCategory] = useState(false);
  const [message, setMessage] = useState<{ text: string; tone: FeedbackTone } | null>(null);
  const handleNewMessage = useCallback<Notify>((text, tone = "info") => {
    setMessage(text ? { text, tone } : null);
  }, []);
  const notifications = useNotificationInbox(signedIn ? user._id : undefined, user.subscription, handleNewMessage);
  const subscriptions = notifications.inbox?.subscriptions ?? [];
  const subscriptionListId = useId();
  const [subscriptionsOpen, setSubscriptionsOpen] = useState(false);
  const [theme, setTheme] = useState<"light" | "dark">();
  const [search, setSearch] = useState(params.get("q") ?? "");
  const desktop = screenSize.width >= 900;
  const navOpen =
    navOverride?.path === pathname
      ? navOverride.open
      : sidebar.status && desktop;
  const drawerOpen = navOpen && !desktop;
  const manuallyOpened = navOverride?.path === pathname && navOverride.open;
  const compactSidebar =
    desktop && navOpen && sidebarCompacted && !manuallyOpened;
  const type = params.get("type");
  const categories = useAppSelector((state) => state.videos.itemsCategories);

  useEffect(() => {
    const resize = () =>
      setScreenSize({ width: window.innerWidth, height: window.innerHeight });
    resize();
    window.addEventListener("resize", resize);
    const saved = window.localStorage.getItem("theme");
    if (saved === "light" || saved === "dark") setTheme(saved);
    return () => window.removeEventListener("resize", resize);
  }, []);

  useEffect(() => {
    const element = header.current;
    if (!element) return;
    const update = () =>
      document.documentElement.style.setProperty(
        "--header-height",
        Math.ceil(element.getBoundingClientRect().height) + "px",
      );
    update();
    const observer = new ResizeObserver(update);
    observer.observe(element);
    return () => {
      observer.disconnect();
      document.documentElement.style.removeProperty("--header-height");
    };
  }, []);

  useEffect(() => {
    if (theme) {
      document.documentElement.classList.toggle("dark", theme === "dark");
      document.documentElement.classList.toggle("light", theme === "light");
      window.localStorage.setItem("theme", theme);
    }
  }, [theme]);
  const setAppearance = useCallback((choice?: "light" | "dark") => {
    if (!choice) {
      document.documentElement.classList.remove("light", "dark");
      window.localStorage.removeItem("theme");
    }
    setTheme(choice);
  }, []);

  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(() => setMessage(null), 3000);
    return () => clearTimeout(timer);
  }, [message]);

  const closeDrawer = useCallback(() => {
    setNavOverride({ path: pathname, open: false });
  }, [pathname]);

  const closeAccountMenu = useCallback(() => {
    if (accountMenu.current?.open) accountMenu.current.open = false;
  }, []);

  useOutsideClick({
    container: navigation,
    trigger: menuButton,
    enabled: drawerOpen || manuallyOpened,
    onOutside: closeDrawer,
  });
  useOutsideClick({
    container: accountMenu,
    enabled: signedIn,
    onOutside: closeAccountMenu,
  });

  useEffect(() => setSearch(params.get("q") ?? ""), [params]);
  useEffect(() => setSidebarCompacted(false), [pathname]);

  useEffect(() => {
    setHideHeader(false);
    let previous = Math.max(0, window.scrollY);
    let movement = 0;
    let frame = 0;
    const observe = () => {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        const position = Math.max(0, window.scrollY);
        const delta = position - previous;
        previous = position;
        if (drawerOpen && delta !== 0) {
          closeDrawer();
          return;
        }
        if (delta < 0) movement = Math.min(0, movement) + delta;
        else if (delta > 0) movement = Math.max(0, movement) + delta;

        if (position === 0 || movement <= -3) {
          setHideHeader(false);
          movement = 0;
        } else if (movement >= 7) {
          if (
            position >= (header.current?.offsetHeight ?? 0) &&
            !header.current?.querySelector(":focus-visible")
          ) {
            setHideHeader(true);
            if (desktop) setSidebarCompacted(true);
          }
          movement = 0;
        }
      });
    };
    window.addEventListener("scroll", observe, { passive: true });
    return () => {
      window.removeEventListener("scroll", observe);
      cancelAnimationFrame(frame);
    };
  }, [closeDrawer, desktop, drawerOpen, pathname]);

  useEffect(() => {
    if (!drawerOpen && !manuallyOpened) return;
    if (drawerOpen) navigation.current?.querySelector("a")?.focus();
    const onEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        closeDrawer();
        menuButton.current?.focus({ preventScroll: true });
      }
    };
    document.addEventListener("keydown", onEscape);
    return () => document.removeEventListener("keydown", onEscape);
  }, [closeDrawer, drawerOpen, manuallyOpened]);

  function submitSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = search.trim();
    router.push(value ? "/?q=" + encodeURIComponent(value) : "/");
  }

  async function changePicture(file: File) {
    if (uploadingPicture) return;
    handleNewMessage("");
    setUploadingPicture(true);
    try {
      const { pic } = await upload(sendRequest, [["pic", file]]);
      const result = await sendRequest<{ pic: string }>("profile/picture", "PATCH", { pic });
      if (!result.success) throw new Error(result.error);
      dispatch(updatePicture(result.data.pic));
      handleNewMessage("Profile picture updated.", "success");
    } catch (error) {
      handleNewMessage(error instanceof Error ? error.message : "Upload failed.", "error");
    } finally {
      clearProgress();
      setUploadingPicture(false);
    }
  }

  async function signOut() {
    const result = await sendRequest("logout", "POST", null, {}, false);
    if (!result.success && result.status !== 401) {
      handleNewMessage(result.error ?? "Could not sign out.", "error");
      return;
    }
    dispatch(changeLoginStatus({ status: false }));
    window.location.replace("/login");
  }

  return (
    <PageContext.Provider
      value={{
        screenSize,
        setSidebarToggle,
        setShowCategory,
        handleNewMessage,
        creatorRevision: notifications.creatorRevision,
        theme,
        setAppearance,
      }}
    >
      <header
        ref={header}
        className="app-header"
        data-hidden={hideHeader && !drawerOpen}
        onFocusCapture={() => setHideHeader(false)}
      >
        <div className="app-brand">
          <button
            ref={menuButton}
            type="button"
            className="icon-button menu-toggle"
            aria-label={
              compactSidebar
                ? "Expand navigation"
                : navOpen
                  ? "Close navigation"
                  : "Open navigation"
            }
            aria-expanded={navOpen && !compactSidebar}
            aria-controls="main-navigation"
            onClick={() =>
              setNavOverride({
                path: pathname,
                open: compactSidebar || !navOpen,
              })
            }
          >
            {drawerOpen ? <X size={21} /> : <Menu size={21} />}
          </button>
          <Brand />
        </div>
        <form className="app-search" role="search" onSubmit={submitSearch}>
          <input
            aria-label="Search videos"
            placeholder="Search videos"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
          {search && (
            <button
              type="button"
              aria-label="Clear search"
              onClick={() => {
                setSearch("");
                if (params.has("q")) router.push("/");
              }}
            >
              <X size={17} />
            </button>
          )}
          <button
            type="submit"
            aria-label="Search"
            style={{ backgroundColor: "transparent" }}
          >
            <Search size={20} />
          </button>
        </form>
        <div className="header-actions">
          <button
            className="icon-button theme-toggle"
            aria-label="Toggle color theme"
            onClick={() =>
              setTheme((current) =>
                (current ??
                  (window.matchMedia("(prefers-color-scheme: dark)").matches
                    ? "dark"
                    : "light")) === "dark"
                  ? "light"
                  : "dark",
              )
            }
          >
            <Sun className="theme-sun" size={19} />
            <Moon className="theme-moon" size={19} />
          </button>
          {signedIn ? (
            <>
              <Link
                href="/post/create"
                className="action-button"
                aria-label="Create a post"
              >
                <Plus size={19} />
                <span>Create</span>
              </Link>
              <NotificationBell key={user._id} {...notifications} />
              <details ref={accountMenu} className="account-menu">
                <summary className="avatar" aria-label="Account menu">
                  <ImageWithFallback src={user.pic && mediaUrl(user.pic)} name={user.firstname || user.lastname} />
                </summary>
                <div>
                  <div className="account-menu-profile">
                    <span className="avatar"><ImageWithFallback src={user.pic && mediaUrl(user.pic)} name={user.firstname || user.lastname} /></span>
                    <div>
                      <strong>{[user.firstname, user.lastname].filter(Boolean).join(" ")}</strong>
                      <button type="button" disabled={uploadingPicture} onClick={() => profilePicture.current?.click()}>
                        {uploadingPicture ? "Updating photo" : "Change photo"}
                      </button>
                    </div>
                    <input ref={profilePicture} hidden type="file" accept="image/jpeg,image/png,image/webp,image/avif"
                      onChange={(event) => {
                        const file = event.currentTarget.files?.[0];
                        event.currentTarget.value = "";
                        if (file) void changePicture(file);
                      }} />
                  </div>
                  <Link href="/studio">Creator Studio</Link>
                  <Link href="/profile">Edit profile</Link>
                  <Link href="/settings">Settings</Link>
                  <Link href="/channel/view">Your channels</Link>
                  <Link href="/channel/create">Create channel</Link>
                  <button onClick={signOut}>Sign out</button>
                </div>
              </details>
            </>
          ) : (
            <Link href="/login" className="action-button" aria-label="Sign in">
              <UserRound size={18} />
              <span>Sign in</span>
            </Link>
          )}
        </div>
      </header>
      <div
        className="app-body"
        data-nav-open={navOpen}
        data-nav-compact={compactSidebar}
      >
        <div className="nav-scrim" aria-hidden="true" />
        <aside
          ref={navigation}
          className="app-nav"
          id="main-navigation"
          inert={!navOpen}
          aria-hidden={!navOpen}
        >
          <nav aria-label="Browse">
            {sections.map(({ href, label, icon: Icon, type: sectionType }) => (
              <Link
                key={href}
                href={href}
                aria-current={
                  (href === "/shorts" && pathname === "/shorts") ||
                  (pathname === "/" && type === sectionType)
                    ? "page"
                    : undefined
                }
                title={compactSidebar ? label : undefined}
                onClick={() => {
                  if (!desktop) closeDrawer();
                }}
              >
                <Icon size={20} aria-hidden="true" />
                <span>{label}</span>
              </Link>
            ))}
          </nav>
          {signedIn && <nav className="subscription-nav" aria-label="Library">
            {libraryLinks.map(({ href, label, icon: Icon }) => <Link key={href} href={href}
              aria-current={pathname === href || (href === "/library/playlists" && pathname === "/library/playlist") ? "page" : undefined}
              title={compactSidebar ? label : undefined} onClick={() => { if (!desktop) closeDrawer(); }}>
              <Icon size={20} aria-hidden="true" /><span>{label}</span>
            </Link>)}
          </nav>}
          {signedIn && (
            <nav className="subscription-nav" aria-label="Subscriptions">
              <button type="button" className="subscription-toggle" aria-label="Subscriptions"
                aria-controls={subscriptionListId} aria-expanded={!compactSidebar && subscriptionsOpen}
                title={compactSidebar ? "Subscriptions" : undefined}
                onClick={() => {
                  if (compactSidebar) {
                    setNavOverride({ path: pathname, open: true });
                    setSubscriptionsOpen(true);
                  } else {
                    setSubscriptionsOpen((current) => !current);
                  }
                }}>
                <ListVideo size={20} aria-hidden="true" />
                <span>Subscriptions</span>
                <ChevronDown className="subscription-chevron" size={16} aria-hidden="true" />
              </button>
              <div className="subscription-list" id={subscriptionListId} hidden={compactSidebar || !subscriptionsOpen}>
                {subscriptions.map((channel) => {
                  const href = "/channel/" + encodeURIComponent(channel.channelHandler);
                  return <Link key={channel._id} href={href}
                    aria-current={pathname === href || pathname === "/channel/" + channel.channelHandler ? "page" : undefined}
                    aria-label={channel.unread ? channel.channelName + ", new posts" : channel.channelName}
                    onClick={() => {
                      if (channel.unread) void notifications.markRead({ channelId: channel._id });
                      if (!desktop) closeDrawer();
                    }}>
                    <span className="subscription-avatar"><ImageWithFallback
                      src={channel.channelPicture && mediaUrl(channel.channelPicture)} name={channel.channelName} /></span>
                    <span className="subscription-name">{channel.channelName}</span>
                    {channel.unread && <i className="subscription-dot" aria-hidden="true" />}
                  </Link>;
                })}
                {!subscriptions.length && <p role={notifications.error ? "alert" : "status"} data-feedback={notifications.error ? "error" : "info"}>
                  {notifications.error ? "Unable to load subscriptions." : notifications.inbox ? "No subscriptions yet." : "Loading subscriptions"}
                </p>}
              </div>
            </nav>
          )}
        </aside>
        <main className="app-content" inert={drawerOpen}>
          {showCategory && pathname === "/" && categories.length > 0 && (
            <CategoryBar categories={categories} query={params.toString()} />
          )}
          {children}
        </main>
      </div>
      {progress !== null && (
        <aside className="media-upload-toast" aria-label="Profile picture upload">
          <UploadProgress percent={progress} label="Profile picture" completionLabel="Saving profile picture" />
        </aside>
      )}
      {message && progress === null && (
        <p className="app-toast" data-feedback={message.tone} role={message.tone === "error" ? "alert" : "status"}>
          {message.text}
        </p>
      )}
    </PageContext.Provider>
  );
}
