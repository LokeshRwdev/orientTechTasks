"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Bell,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  LayoutDashboard,
  Layers,
  LogOut,
  Menu,
  Moon,
  Plus,
  Search,
  Settings,
  ShieldCheck,
  Sun,
  Users,
} from "lucide-react";
import { Avatar } from "@/components/ui/Avatar";
import { useTheme } from "@/components/providers/ThemeProvider";
import { cn } from "@/lib/utils";
import type { NotificationRecord, ProfileRecord } from "@/types/cadences";

interface AppShellProps {
  currentUser: ProfileRecord | null;
  notifications?: NotificationRecord[];
  onMarkNotificationRead?: (id: string) => void;
  onMarkAllRead?: () => void;
  onOpenNewTask?: () => void;
  searchQuery?: string;
  onSearchChange?: (q: string) => void;
  canCreateTask?: boolean;
  children: React.ReactNode;
}

const NAV_ITEMS = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/tasks", label: "Tasks", icon: CheckCircle2 },
  { href: "/people", label: "People & Team", icon: Users },
  { href: "/roles", label: "Roles & Duties", icon: ShieldCheck },
  { href: "/settings", label: "Settings", icon: Settings },
];

export function AppShell({
  currentUser,
  notifications = [],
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
  const [mobileOpen, setMobileOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [localSearch, setLocalSearch] = useState("");
  const searchInputRef = useRef<HTMLInputElement>(null);
  const notifRef = useRef<HTMLDivElement>(null);
  const profileRef = useRef<HTMLDivElement>(null);

  const effectiveSearch = searchQuery !== undefined ? searchQuery : localSearch;
  const unreadCount = notifications.filter((n) => !n.is_read).length;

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
        setMobileOpen(false);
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

  const displayName = currentUser?.full_name ?? "cadences User";
  const displayRole = currentUser?.role?.name ?? "Member";

  return (
    <div className="min-h-screen flex bg-light-surface dark:bg-dark-surface">
      {/* Mobile Sidebar Backdrop */}
      {mobileOpen && (
        <div
          className="fixed inset-0 bg-light-on-surface/40 z-30 lg:hidden"
          onClick={() => setMobileOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Collapsible Left Sidebar */}
      <aside
        id="app-sidebar"
        className={cn(
          "fixed lg:sticky top-0 left-0 z-40 h-screen bg-light-surface-container-lowest dark:bg-dark-surface-container-low border-r border-light-outline-variant dark:border-dark-outline-variant flex flex-col justify-between transition-all duration-surface-enter ease-surface-enter shrink-0",
          collapsed ? "w-16" : "w-60",
          mobileOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0",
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
                  cadences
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
            {NAV_ITEMS.map((item) => {
              const isActive =
                pathname === item.href || pathname.startsWith(`${item.href}/`);
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileOpen(false)}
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
        <header className="sticky top-0 z-20 h-16 bg-light-surface-container-lowest dark:bg-dark-surface-container-low border-b border-light-outline-variant dark:border-dark-outline-variant px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 flex-1 max-w-md min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden inline-flex items-center justify-center w-9 h-9 rounded text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container dark:hover:bg-dark-surface-container shrink-0"
            >
              <Menu className="w-[22px] h-[22px]" aria-hidden="true" />
            </button>
            <div className="relative flex-1 min-w-0">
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

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            {canCreateTask && (
              <button
                type="button"
                onClick={() => {
                  if (onOpenNewTask) onOpenNewTask();
                  else router.push("/tasks?new=1");
                }}
                className="shrink-0 whitespace-nowrap inline-flex items-center justify-center gap-1.5 px-3 sm:px-3.5 py-2 rounded bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-body text-label-lg hover:bg-light-primary-container dark:hover:bg-dark-primary-container dark:hover:text-dark-on-primary-container focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary transition-colors duration-state-change ease-state-change cursor-pointer"
              >
                <Plus className="w-[18px] h-[18px]" aria-hidden="true" />
                <span>New task</span>
              </button>
            )}

            {/* Notifications */}
            <div ref={notifRef} className="relative shrink-0">
              <button
                type="button"
                onClick={() => setNotifOpen((v) => !v)}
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
                <div className="absolute right-0 mt-2 w-80 bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-md shadow-[var(--cadences-shadow-overlay)] p-3 z-50">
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
                            setNotifOpen(false);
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
                <div className="absolute right-0 mt-2 w-56 bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-md shadow-[var(--cadences-shadow-overlay)] p-2 z-50 flex flex-col gap-1">
                  <div className="px-2.5 py-2 border-b border-light-outline-variant dark:border-dark-outline-variant">
                    <p className="font-body text-label-lg text-light-on-surface dark:text-dark-on-surface truncate">
                      {displayName}
                    </p>
                    <p className="font-body text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                      {currentUser?.email ?? ""}
                    </p>
                  </div>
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
        <main className="flex-1 p-6 pb-24 max-w-[1440px] w-full mx-auto flex flex-col gap-6">
          {children}
        </main>
      </div>
    </div>
  );
}
