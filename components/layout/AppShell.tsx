"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Bell,
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  LayoutDashboard,
  Layers,
  LogOut,
  Moon,
  Plus,
  Search,
  Settings,
  StickyNote,
  Sun,
  Users,
} from "lucide-react";
import { Avatar } from "@/components/ui/Avatar";
import { useTheme } from "@/components/providers/ThemeProvider";
import { cn } from "@/lib/utils";
import type { NotificationRecord, ProfileRecord } from "@/types/cadence";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
}

interface AppShellProps {
  currentUser: ProfileRecord | null;
  notifications: Promise<NotificationRecord[]>;
  onMarkNotificationRead?: (id: string) => void;
  onMarkAllRead?: () => void;
  onOpenNewTask?: () => void;
  searchQuery?: string;
  onSearchChange?: (q: string) => void;
  canCreateTask?: boolean;
  children: React.ReactNode;
}

const MAIN_NAV_ITEMS = [
  {
    href: "/dashboard",
    label: "Dashboard",
    shortLabel: "Dashboard",
    icon: LayoutDashboard,
  },
  { href: "/tasks", label: "Tasks", shortLabel: "Tasks", icon: CheckCircle2 },
  {
    href: "/people",
    label: "People & Team",
    shortLabel: "People",
    icon: Users,
  },
  {
    href: "/events",
    label: "Events",
    shortLabel: "Events",
    icon: CalendarDays,
  },
  // {
  //   href: "/roles",
  //   label: "Roles & Duties",
  //   shortLabel: "Roles",
  //   icon: ShieldCheck,
  // },
];

const NOTES_NAV_ITEM = {
  href: "/notes",
  label: "Work notes",
  shortLabel: "Notes",
  icon: StickyNote,
};

const DESKTOP_NAV_ITEMS = [
  ...MAIN_NAV_ITEMS,
  NOTES_NAV_ITEM,
  {
    href: "/settings",
    label: "Settings",
    shortLabel: "Settings",
    icon: Settings,
  },
];

const MOBILE_NAV_ITEMS = [
  ...MAIN_NAV_ITEMS,
  NOTES_NAV_ITEM,
];

export function AppShell({
  currentUser,
  notifications,
  onMarkNotificationRead,
  onMarkAllRead,
  onOpenNewTask,
  searchQuery,
  onSearchChange,
  canCreateTask = true,
  children,
}: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const { theme, toggleTheme } = useTheme();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [pwaInstalled, setPwaInstalled] = useState(false);
  const isIosDevice =
    typeof navigator !== "undefined" &&
    (/iphone|ipad|ipod/i.test(navigator.userAgent) ||
      (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1));
  const [installHelpOpen, setInstallHelpOpen] = useState(false);
  const [localSearch, setLocalSearch] = useState("");
  const searchInputRef = useRef<HTMLInputElement>(null);
  const notifRef = useRef<HTMLDivElement>(null);
  const profileRef = useRef<HTMLDivElement>(null);

  const effectiveSearch = searchQuery !== undefined ? searchQuery : localSearch;

  useEffect(() => {
    const standaloneNavigator = navigator as Navigator & { standalone?: boolean };
    const standaloneQuery = window.matchMedia("(display-mode: standalone)");
    const updateInstalledState = () => {
      setPwaInstalled(standaloneQuery.matches || standaloneNavigator.standalone === true);
    };
    const handleBeforeInstallPrompt = (event: Event) => {
      event.preventDefault();
      setInstallPrompt(event as BeforeInstallPromptEvent);
    };
    const handleInstalled = () => {
      setPwaInstalled(true);
      setInstallPrompt(null);
    };

    updateInstalledState();
    standaloneQuery.addEventListener("change", updateInstalledState);
    window.addEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
    window.addEventListener("appinstalled", handleInstalled);
    return () => {
      standaloneQuery.removeEventListener("change", updateInstalledState);
      window.removeEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
      window.removeEventListener("appinstalled", handleInstalled);
    };
  }, []);

  const handleInstallApp = async () => {
    setProfileMenuOpen(false);
    if (!installPrompt) {
      setInstallHelpOpen(true);
      return;
    }

    const prompt = installPrompt;
    await prompt.prompt();
    const choice = await prompt.userChoice;
    setInstallPrompt(null);
    if (choice.outcome === "accepted") setPwaInstalled(true);
  };

  useEffect(() => {
    if (mobileSearchOpen) searchInputRef.current?.focus();
  }, [mobileSearchOpen]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      if (
        tag === "INPUT" ||
        tag === "TEXTAREA" ||
        tag === "SELECT" ||
        target?.isContentEditable
      ) {
        return;
      }
      if (e.key === "/") {
        e.preventDefault();
        searchInputRef.current?.focus();
      } else if ((e.key === "n" || e.key === "N") && canCreateTask) {
        e.preventDefault();
        if (onOpenNewTask) {
          onOpenNewTask();
        } else {
          router.push("/tasks?new=1");
        }
      } else if (e.key === "Escape") {
        setNotifOpen(false);
        setProfileMenuOpen(false);
        setMobileSearchOpen(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [canCreateTask, onOpenNewTask, router]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
      if (
        profileRef.current &&
        !profileRef.current.contains(e.target as Node)
      ) {
        setProfileMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const handleSearchInput = (value: string) => {
    if (onSearchChange) {
      onSearchChange(value);
    } else {
      setLocalSearch(value);
    }
  };

  const handleSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter" && !onSearchChange && localSearch.trim()) {
      router.push(`/tasks?q=${encodeURIComponent(localSearch.trim())}`);
    }
  };

  const displayName = currentUser?.full_name ?? "OTgrip Tasks User";
  const displayRole = currentUser?.role?.name ?? "Member";

  return (
    <div className="min-h-screen flex bg-light-surface dark:bg-dark-surface">
      {/* Desktop Collapsible Left Sidebar */}
      <aside
        id="app-sidebar"
        className={cn(
          "hidden lg:flex sticky top-0 left-0 z-40 h-screen bg-light-surface-container-lowest dark:bg-dark-surface-container-low border-r border-light-outline-variant dark:border-dark-outline-variant flex-col justify-between transition-all duration-surface-enter ease-surface-enter shrink-0",
          collapsed ? "w-16" : "w-60",
        )}
      >
        <div className="flex flex-col gap-6 p-4">
          {/* Brand Header */}
          <div className="flex items-center justify-between gap-2 px-1 h-10">
            <Link
              href="/dashboard"
              className="flex items-center gap-2.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary rounded"
            >
              <span className="w-8 h-8 rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary flex items-center justify-center shrink-0">
                <Layers className="w-5 h-5" aria-hidden="true" />
              </span>
              {!collapsed && (
                <span className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface tracking-tight">
                  OTgrip Tasks
                </span>
              )}
            </Link>
            <button
              type="button"
              onClick={() => setCollapsed((c) => !c)}
              aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
              className="hidden lg:inline-flex items-center justify-center w-8 h-8 rounded text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container dark:hover:bg-dark-surface-container transition-colors duration-state-change focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary cursor-pointer"
            >
              {collapsed ? (
                <ChevronRight
                  className="w-[18px] h-[18px]"
                  aria-hidden="true"
                />
              ) : (
                <ChevronLeft className="w-[18px] h-[18px]" aria-hidden="true" />
              )}
            </button>
          </div>

          {/* Primary Navigation */}
          <nav aria-label="Main navigation" className="flex flex-col gap-1">
            {DESKTOP_NAV_ITEMS.map((item) => {
              const isActive =
                pathname === item.href || pathname.startsWith(`${item.href}/`);
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  prefetch={item.href === "/settings" ? false : null}
                  aria-current={isActive ? "page" : undefined}
                  title={collapsed ? item.label : undefined}
                  className={cn(
                    "flex items-center gap-3 px-3 py-2.5 rounded font-body text-label-lg transition-colors duration-state-change focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary",
                    isActive
                      ? "bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container"
                      : "text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container dark:hover:bg-dark-surface-container hover:text-light-on-surface dark:hover:text-dark-on-surface",
                  )}
                >
                  <Icon className="w-5 h-5 shrink-0" aria-hidden="true" />
                  {!collapsed && <span>{item.label}</span>}
                </Link>
              );
            })}
          </nav>
        </div>

        {/* Signed-in User Footer */}
        <div className="p-4 border-t border-light-outline-variant dark:border-dark-outline-variant">
          <Link
            href={currentUser ? `/people/${currentUser.id}` : "/settings"}
            className="flex items-center gap-3 px-1 py-1.5 rounded hover:bg-light-surface-container dark:hover:bg-dark-surface-container transition-colors duration-state-change focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary"
          >
            <Avatar
              src={currentUser?.avatar_url}
              name={displayName}
              size="md"
            />
            {!collapsed && (
              <div className="min-w-0 flex-1">
                <p className="font-body text-label-md text-light-on-surface dark:text-dark-on-surface font-semibold truncate">
                  {displayName}
                </p>
                <p className="font-body text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                  {displayRole}
                </p>
              </div>
            )}
          </Link>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Utility Bar */}
        <header className="sticky top-0 z-20 h-16 bg-light-surface-container-lowest dark:bg-dark-surface-container-low border-b border-light-outline-variant dark:border-dark-outline-variant px-3 sm:px-6 flex items-center justify-between gap-2 sm:gap-4">
          <div className="flex items-center gap-2 sm:gap-3 flex-1 max-w-md min-w-0">
            <Link
              href="/dashboard"
              aria-label="OTgrip Tasks home"
              className="lg:hidden inline-flex items-center gap-2 shrink-0 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary"
            >
              <span className="w-8 h-8 rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary flex items-center justify-center shrink-0">
                <Layers className="w-5 h-5" aria-hidden="true" />
              </span>
              <span className="hidden sm:inline font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface tracking-tight">
                OTgrip Tasks
              </span>
            </Link>
            <button
              type="button"
              onClick={() => setMobileSearchOpen((open) => !open)}
              aria-label={mobileSearchOpen ? "Close search" : "Open search"}
              aria-expanded={mobileSearchOpen}
              className="sm:hidden inline-flex items-center justify-center w-9 h-9 rounded text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container dark:hover:bg-dark-surface-container shrink-0"
            >
              <Search className="w-5 h-5" aria-hidden="true" />
            </button>
            <div className="relative hidden sm:block flex-1 min-w-0">
              <Search
                className="w-[18px] h-[18px] text-light-on-surface-variant dark:text-dark-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                ref={searchInputRef}
                type="search"
                value={effectiveSearch}
                onChange={(e) => handleSearchInput(e.target.value)}
                onKeyDown={handleSearchKeyDown}
                placeholder="Search tasks, people, or tags..."
                aria-label="Global search"
                className="w-full pl-9 pr-10 py-1.5 rounded bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant text-body-md text-light-on-surface dark:text-dark-on-surface placeholder:text-light-on-surface-variant dark:placeholder:text-dark-on-surface-variant focus:outline-none focus:ring-2 focus:ring-light-primary dark:focus:ring-dark-primary"
              />
              <kbd className="hidden sm:inline-flex items-center justify-center px-1.5 py-0.5 rounded-sm bg-light-surface-container-high dark:bg-dark-surface-container-high text-light-on-surface-variant dark:text-dark-on-surface-variant font-mono text-mono-sm absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none">
                /
              </kbd>
            </div>
          </div>

          {mobileSearchOpen && (
            <div className="sm:hidden absolute top-full left-0 right-0 p-3 bg-light-surface-container-lowest dark:bg-dark-surface-container-low border-b border-light-outline-variant dark:border-dark-outline-variant shadow-md">
              <div className="relative">
                <Search
                  className="w-[18px] h-[18px] text-light-on-surface-variant dark:text-dark-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  ref={searchInputRef}
                  type="search"
                  value={effectiveSearch}
                  onChange={(e) => handleSearchInput(e.target.value)}
                  onKeyDown={handleSearchKeyDown}
                  placeholder="Search tasks, people, or tags..."
                  aria-label="Global search"
                  className="w-full pl-9 pr-3 py-2.5 rounded bg-light-surface-container-low dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant text-body-md text-light-on-surface dark:text-dark-on-surface placeholder:text-light-on-surface-variant dark:placeholder:text-dark-on-surface-variant focus:outline-none focus:ring-2 focus:ring-light-primary dark:focus:ring-dark-primary"
                />
              </div>
            </div>
          )}

          <div className="flex items-center gap-0.5 sm:gap-3 shrink-0">
            {canCreateTask && (
              <button
                type="button"
                onClick={() => {
                  if (onOpenNewTask) onOpenNewTask();
                  else router.push("/tasks?new=1");
                }}
                aria-label="New task"
                className="shrink-0 whitespace-nowrap inline-flex items-center justify-center gap-1.5 w-9 h-9 sm:w-auto sm:h-auto sm:px-3.5 sm:py-2 rounded bg-light-primary dark:bg-dark-primary text-white font-body text-label-lg hover:bg-light-primary-container dark:hover:bg-dark-primary-container focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary transition-colors duration-state-change ease-state-change cursor-pointer"
              >
                <Plus className="w-[18px] h-[18px]" aria-hidden="true" />
                <span className="hidden sm:inline">New task</span>
              </button>
            )}

            {/* Notifications */}
            <div ref={notifRef} className="relative shrink-0">
              <React.Suspense fallback={
                <span role="status" aria-label="Loading notifications" className="inline-flex h-9 w-9 items-center justify-center opacity-60">
                  <Bell className="h-5 w-5" aria-hidden="true" />
                </span>
              }>
                <NotificationMenu
                  source={notifications}
                  notifOpen={notifOpen}
                  onOpenChange={setNotifOpen}
                  onMarkNotificationRead={onMarkNotificationRead}
                  onMarkAllRead={onMarkAllRead}
                />
              </React.Suspense>
            </div>

            {/* Theme Toggle */}
            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Toggle light or dark theme"
              className="shrink-0 inline-flex items-center justify-center w-9 h-9 rounded text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container dark:hover:bg-dark-surface-container hover:text-light-on-surface dark:hover:text-dark-on-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary transition-colors duration-state-change cursor-pointer"
            >
              {theme === "dark" ? (
                <Sun className="w-5 h-5" aria-hidden="true" />
              ) : (
                <Moon className="w-5 h-5" aria-hidden="true" />
              )}
            </button>

            {/* Profile Avatar Menu */}
            <div ref={profileRef} className="relative shrink-0">
              <button
                type="button"
                onClick={() => setProfileMenuOpen((v) => !v)}
                aria-label="User profile menu"
                aria-expanded={profileMenuOpen}
                className="flex items-center gap-2 rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary cursor-pointer"
              >
                <Avatar
                  src={currentUser?.avatar_url}
                  name={displayName}
                  size="md"
                />
              </button>
              {profileMenuOpen && (
                <div className="absolute right-0 mt-2 w-56 bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-md shadow-[var(--cadence-shadow-overlay)] p-2 z-50 flex flex-col gap-1">
                  <div className="px-2.5 py-2 border-b border-light-outline-variant dark:border-dark-outline-variant">
                    <p className="font-body text-label-lg text-light-on-surface dark:text-dark-on-surface truncate">
                      {displayName}
                    </p>
                    <p className="font-body text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                      {currentUser?.email ?? ""}
                    </p>
                  </div>
                  {!pwaInstalled && (
                    <button
                      type="button"
                      onClick={() => void handleInstallApp()}
                      className="flex items-center gap-2 px-2.5 py-1.5 rounded text-body-sm text-left hover:bg-light-surface-container dark:hover:bg-dark-surface-container"
                    >
                      <Download className="h-4 w-4" aria-hidden="true" />
                      <span>Add to home screen</span>
                    </button>
                  )}
                  {currentUser && (
                    <Link
                      href={`/people/${currentUser.id}`}
                      onClick={() => setProfileMenuOpen(false)}
                      className="px-2.5 py-1.5 rounded text-body-sm hover:bg-light-surface-container dark:hover:bg-dark-surface-container"
                    >
                      My profile
                    </Link>
                  )}
                  <Link
                    href="/settings"
                    onClick={() => setProfileMenuOpen(false)}
                    className="px-2.5 py-1.5 rounded text-body-sm hover:bg-light-surface-container dark:hover:bg-dark-surface-container"
                  >
                    Workspace settings
                  </Link>
                  <form action="/auth/signout" method="post">
                    <button
                      type="submit"
                      className="w-full text-left px-2.5 py-1.5 rounded text-body-sm text-danger hover:bg-danger-container/40 flex items-center gap-2 cursor-pointer"
                    >
                      <LogOut className="w-4 h-4" aria-hidden="true" />
                      <span>Sign out</span>
                    </button>
                  </form>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Main Workspace */}
        <main className="flex-1 p-4 pb-24 sm:p-6 sm:pb-24 lg:pb-8 max-w-[1440px] w-full mx-auto flex flex-col gap-5 sm:gap-6">
          {children}
        </main>
      </div>

      {/* Mobile & Tablet Bottom Navigation Bar */}
      <nav
        aria-label="Mobile navigation"
        className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-light-surface-container-lowest/95 dark:bg-dark-surface-container-low/95 backdrop-blur-md border-t border-light-outline-variant dark:border-dark-outline-variant pb-[env(safe-area-inset-bottom)]"
      >
        <div className="grid grid-cols-5 h-16 px-1">
          {MOBILE_NAV_ITEMS.map((item) => {
            const isActive =
              pathname === item.href || pathname.startsWith(`${item.href}/`);
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={isActive ? "page" : undefined}
                className={cn(
                  "flex flex-col items-center justify-center gap-1 min-w-0 rounded transition-colors duration-state-change focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary",
                  isActive
                    ? "text-light-on-secondary-container dark:text-dark-on-secondary-container"
                    : "text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface",
                )}
              >
                <span
                  className={cn(
                    "inline-flex items-center justify-center px-3 py-1 rounded-full transition-colors duration-state-change",
                    isActive &&
                      "bg-light-secondary-container dark:bg-dark-secondary-container",
                  )}
                >
                  <Icon className="w-[18px] h-[18px]" aria-hidden="true" />
                </span>
                <span
                  className={cn(
                    "font-body text-label-sm leading-none truncate max-w-full px-0.5",
                    isActive && "font-semibold",
                  )}
                >
                  {item.shortLabel}
                </span>
              </Link>
            );
          })}
        </div>
      </nav>

      {installHelpOpen && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 p-4"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setInstallHelpOpen(false);
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="pwa-install-title"
            className="w-full max-w-md rounded-lg border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-low p-5 shadow-[var(--cadence-shadow-overlay)]"
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 id="pwa-install-title" className="font-headline text-headline-md">Add OTgrip Tasks to your home screen</h2>
                <p className="mt-2 font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  {isIosDevice
                    ? "In Safari, tap the Share button, choose “Add to Home Screen,” then tap “Add.”"
                    : "Open your browser menu and choose “Install app” or “Add to Home screen.” You can also use the install icon in the address bar when it appears."}
                </p>
              </div>
              <button
                type="button"
                aria-label="Close install instructions"
                onClick={() => setInstallHelpOpen(false)}
                className="rounded px-2 py-1 text-light-on-surface-variant hover:bg-light-surface-container dark:text-dark-on-surface-variant dark:hover:bg-dark-surface-container"
              >
                ×
              </button>
            </div>
            <button
              type="button"
              onClick={() => setInstallHelpOpen(false)}
              className="mt-5 min-h-10 rounded bg-light-primary px-4 py-2 font-body text-label-lg font-semibold text-white"
            >
              Got it
            </button>
          </section>
        </div>
      )}
    </div>
  );
}

function NotificationMenu({
  source, notifOpen, onOpenChange, onMarkNotificationRead, onMarkAllRead,
}: Pick<AppShellProps, "onMarkNotificationRead" | "onMarkAllRead"> & {
  source: Promise<NotificationRecord[]>;
  notifOpen: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const router = useRouter();
  const notifications = React.use(source);
  const unreadCount = notifications.filter((n) => !n.is_read).length;

  return (
    <>
      <button
        type="button"
        onClick={() => onOpenChange(!notifOpen)}
        aria-label="Notifications"
        aria-expanded={notifOpen}
        className="relative inline-flex items-center justify-center w-9 h-9 rounded text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container dark:hover:bg-dark-surface-container hover:text-light-on-surface dark:hover:text-dark-on-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary transition-colors duration-state-change cursor-pointer"
      >
        <Bell className="w-5 h-5" aria-hidden="true" />
        {unreadCount > 0 && (
          <span
            className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-danger"
            aria-label={`${unreadCount} unread notifications`}
          />
        )}
      </button>

      {notifOpen && (
        <div className="absolute right-0 mt-2 w-[min(20rem,calc(100vw-1.5rem))] sm:w-80 max-sm:fixed max-sm:right-3 max-sm:top-20 max-sm:mt-0 bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-md shadow-[var(--cadence-shadow-overlay)] p-3 z-50">
          <div className="flex items-center justify-between pb-2 mb-2 border-b border-light-outline-variant dark:border-dark-outline-variant">
            <span className="font-body text-label-lg text-light-on-surface dark:text-dark-on-surface">
              Deadline alerts
            </span>
            <div className="flex items-center gap-2">
              <span className="font-mono text-mono-sm text-danger tabular-nums">
                {unreadCount} unread
              </span>
              {unreadCount > 0 && onMarkAllRead && (
                <button
                  type="button"
                  onClick={onMarkAllRead}
                  className="font-body text-label-md text-light-primary dark:text-dark-primary hover:underline cursor-pointer"
                >
                  Mark read
                </button>
              )}
            </div>
          </div>
          <div className="flex flex-col gap-1.5 max-h-72 overflow-y-auto">
            {notifications.length === 0 ? (
              <p className="py-4 text-center font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                No deadline alerts right now.
              </p>
            ) : (
              notifications.slice(0, 10).map((n) => (
                <button
                  key={n.id}
                  type="button"
                  onClick={() => {
                    onMarkNotificationRead?.(n.id);
                    onOpenChange(false);
                    if (n.task_id) router.push(`/tasks/${n.task_id}`);
                  }}
                  className={cn(
                    "w-full text-left p-2 rounded hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container flex items-start justify-between gap-2 transition-colors duration-state-change cursor-pointer",
                    !n.is_read &&
                      "bg-light-surface-container-low/70 dark:bg-dark-surface-container/60",
                  )}
                >
                  <div className="min-w-0">
                    <p className="font-body text-label-md text-light-on-surface dark:text-dark-on-surface line-clamp-2">
                      {n.message}
                    </p>
                    {n.task && (
                      <p className="font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
                        {n.task.task_key}
                      </p>
                    )}
                  </div>
                  <span
                    className={cn(
                      "w-2 h-2 rounded-full mt-1.5 shrink-0",
                      n.type === "overdue"
                        ? "bg-danger"
                        : n.type === "due_soon"
                          ? "bg-warning"
                          : "bg-info",
                    )}
                  />
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </>
  );
}
