"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Activity,
  BarChart3,
  BookOpen,
  Camera,
  ChevronLeft,
  ChevronRight,
  Droplets,
  FileText,
  Flame,
  LayoutDashboard,
  Lock,
  Menu,
  Moon,
  Settings,
  Sun,
  WifiOff,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { useApp } from "./app-context";
import {
  formatReadableDate,
  shiftDateStr,
} from "@/lib/client-utils";
import { cn } from "@/lib/utils";

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const {
    selectedDate,
    todayStr,
    setSelectedDate,
    theme,
    setThemeLocal,
    pinEnabled,
    pinUnlocked,
    setPinUnlockedState,
    isOnline,
    offlineQueueCount,
    t,
    refreshAppState,
  } = useApp();

  const [moreOpen, setMoreOpen] = useState(false);
  const [pinInput, setPinInput] = useState("");
  const [pinError, setPinError] = useState<string | null>(null);
  const [unlocking, setUnlocking] = useState(false);

  const navItems = [
    { href: "/", label: t.nav.dashboard, icon: LayoutDashboard },
    { href: "/scanner", label: t.nav.scanner, icon: Camera },
    { href: "/diary", label: t.nav.diary, icon: BookOpen },
    { href: "/progress", label: t.nav.progress, icon: BarChart3 },
    { href: "/exercise", label: t.nav.exercise, icon: Activity },
    { href: "/water", label: t.nav.water, icon: Droplets },
    { href: "/reports", label: t.nav.reports, icon: FileText },
    { href: "/settings", label: t.nav.settings, icon: Settings },
  ];

  const mobilePrimary = navItems.slice(0, 4);
  const mobileSecondary = navItems.slice(4);

  async function toggleQuickTheme() {
    const next = theme === "dark" ? "light" : "dark";
    setThemeLocal(next);
    await fetch("/api/settings", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ theme: next }),
    }).catch(() => null);
  }

  async function handleLockNow() {
    await fetch("/api/auth/pin", { method: "DELETE" }).catch(() => null);
    setPinUnlockedState(false);
  }

  async function handleUnlockSubmit(e: React.FormEvent) {
    e.preventDefault();
    setPinError(null);
    setUnlocking(true);
    try {
      const res = await fetch("/api/auth/pin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pin: pinInput }),
      });
      const data = await res.json();
      if (!res.ok) {
        setPinError(data?.error || "Incorrect PIN");
        return;
      }
      setPinInput("");
      setPinUnlockedState(true);
      await refreshAppState();
      window.dispatchEvent(new CustomEvent("caloriepulse:data-updated"));
    } catch {
      setPinError("Failed to verify PIN");
    } finally {
      setUnlocking(false);
    }
  }

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-background text-foreground">
      {/* PIN Lock Modal Overlay */}
      {pinEnabled && !pinUnlocked && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-background/95 backdrop-blur-xl p-4">
          <form
            onSubmit={handleUnlockSubmit}
            className="glass-surface w-full max-w-sm rounded-2xl p-6 space-y-4 text-center"
          >
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-primary/15 text-primary">
              <Lock className="h-6 w-6" />
            </div>
            <div>
              <h2 className="text-lg font-semibold">CaloriePulse Locked</h2>
              <p className="text-sm text-muted-foreground mt-1">
                Enter your local PIN to unlock nutrition data.
              </p>
            </div>
            <Input
              type="password"
              inputMode="numeric"
              pattern="\d{4,8}"
              maxLength={8}
              placeholder="Enter 4-8 digit PIN"
              value={pinInput}
              onChange={(e) => setPinInput(e.target.value)}
              className="text-center text-lg tracking-widest h-12"
              autoFocus
            />
            {pinError && (
              <p className="text-xs text-destructive font-medium">{pinError}</p>
            )}
            <Button
              type="submit"
              disabled={unlocking || pinInput.length < 4}
              className="w-full h-11 rounded-xl font-medium"
            >
              {unlocking ? "Unlocking..." : "Unlock"}
            </Button>
          </form>
        </div>
      )}

      {/* Desktop Glass Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 border-r border-border bg-sidebar backdrop-blur-xl px-4 py-5 z-30">
        <div className="flex items-center gap-3 px-2 mb-6">
          <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-primary/15 text-primary ring-1 ring-primary/30">
            <Flame className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <div className="font-semibold tracking-tight text-base truncate">
              {t.appName}
            </div>
            <div className="text-[11px] text-muted-foreground truncate">
              {t.tagline}
            </div>
          </div>
        </div>

        <Link
          href="/scanner"
          className="mb-5 flex items-center justify-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground shadow-sm transition hover:opacity-90 active:scale-[0.99]"
        >
          <Camera className="h-4 w-4" />
          <span>{t.dashboard.scanMeal}</span>
        </Link>

        <nav className="flex-1 space-y-1 overflow-y-auto">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active =
              item.href === "/"
                ? pathname === "/"
                : pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors",
                  active
                    ? "bg-sidebar-accent text-sidebar-accent-foreground"
                    : "text-muted-foreground hover:bg-muted/60 hover:text-foreground"
                )}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="pt-4 mt-4 border-t border-border flex items-center justify-between gap-2 px-1">
          <Button
            variant="ghost"
            size="sm"
            onClick={toggleQuickTheme}
            className="gap-2 text-xs text-muted-foreground"
          >
            {theme === "dark" ? (
              <Sun className="h-3.5 w-3.5" />
            ) : (
              <Moon className="h-3.5 w-3.5" />
            )}
            <span>{theme === "dark" ? "Light" : "Dark"}</span>
          </Button>
          {pinEnabled && (
            <Button
              variant="ghost"
              size="sm"
              onClick={handleLockNow}
              className="gap-1.5 text-xs text-muted-foreground"
              title="Lock app with PIN"
            >
              <Lock className="h-3.5 w-3.5" />
              <span>Lock</span>
            </Button>
          )}
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-64 flex flex-col min-h-screen pb-24 lg:pb-8">
        {/* Sticky Top Header */}
        <header className="sticky top-0 z-20 border-b border-border bg-background/80 backdrop-blur-xl px-4 sm:px-6 py-3">
          <div className="mx-auto max-w-6xl flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 lg:hidden">
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-primary/15 text-primary">
                <Flame className="h-4 w-4" />
              </div>
              <span className="font-semibold text-sm tracking-tight">
                {t.appName}
              </span>
            </div>

            {/* Date Selector */}
            <div className="flex items-center gap-1 rounded-xl border border-border bg-card/70 p-1">
              <button
                type="button"
                aria-label="Previous day"
                onClick={() =>
                  selectedDate && setSelectedDate(shiftDateStr(selectedDate, -1))
                }
                className="flex h-8 w-8 items-center justify-center rounded-lg hover:bg-muted transition-colors"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <input
                type="date"
                aria-label="Selected date"
                value={selectedDate}
                max={todayStr || undefined}
                onChange={(e) => {
                  if (e.target.value) setSelectedDate(e.target.value);
                }}
                className="bg-transparent px-2 text-xs sm:text-sm font-medium tabular-nums outline-none cursor-pointer"
              />
              <button
                type="button"
                aria-label="Next day"
                onClick={() =>
                  selectedDate && setSelectedDate(shiftDateStr(selectedDate, 1))
                }
                className="flex h-8 w-8 items-center justify-center rounded-lg hover:bg-muted transition-colors"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
              {todayStr && selectedDate && selectedDate !== todayStr && (
                <button
                  type="button"
                  onClick={() => setSelectedDate(todayStr)}
                  className="hidden sm:inline-flex px-2 py-1 text-xs font-medium text-primary hover:underline"
                >
                  {t.common.today}
                </button>
              )}
            </div>

            <div className="flex items-center gap-2">
              <span className="hidden md:inline-block text-xs text-muted-foreground font-medium">
                {formatReadableDate(selectedDate, todayStr)}
              </span>
              <Link
                href="/scanner"
                className="lg:hidden inline-flex items-center justify-center h-9 w-9 rounded-xl bg-primary text-primary-foreground shadow-sm"
                aria-label="Open Food Scanner"
              >
                <Camera className="h-4 w-4" />
              </Link>
              <button
                type="button"
                onClick={toggleQuickTheme}
                aria-label="Toggle theme"
                className="lg:hidden inline-flex items-center justify-center h-9 w-9 rounded-xl border border-border bg-card/80"
              >
                {theme === "dark" ? (
                  <Sun className="h-4 w-4" />
                ) : (
                  <Moon className="h-4 w-4" />
                )}
              </button>
            </div>
          </div>

          {(!isOnline || offlineQueueCount > 0) && (
            <div className="mx-auto max-w-6xl mt-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-1.5 text-xs text-amber-300 flex items-center justify-between gap-2">
              <span className="flex items-center gap-2">
                <WifiOff className="h-3.5 w-3.5 shrink-0" />
                {!isOnline
                  ? "Offline mode: manual food entries will queue locally and sync when reconnected."
                  : `${offlineQueueCount} offline meal(s) queued — syncing when server responds.`}
              </span>
            </div>
          )}
        </header>

        <main className="flex-1 mx-auto w-full max-w-6xl px-4 sm:px-6 py-5 sm:py-6">
          {children}
        </main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Mobile Navigation"
        className="lg:hidden fixed bottom-0 inset-x-0 z-30 border-t border-border bg-background/90 backdrop-blur-xl px-2 pt-1.5 pb-[max(0.5rem,env(safe-area-inset-bottom))]"
      >
        <div className="grid grid-cols-5 gap-1">
          {mobilePrimary.map((item) => {
            const Icon = item.icon;
            const active =
              item.href === "/"
                ? pathname === "/"
                : pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "flex flex-col items-center justify-center gap-0.5 rounded-xl py-1.5 min-h-[48px] text-[11px] font-medium transition-colors",
                  active ? "text-primary" : "text-muted-foreground"
                )}
              >
                <Icon className="h-5 w-5" />
                <span className="truncate max-w-[68px]">
                  {item.label.replace("Food ", "")}
                </span>
              </Link>
            );
          })}

          <Sheet open={moreOpen} onOpenChange={setMoreOpen}>
            <SheetTrigger
              render={
                <button
                  type="button"
                  className={cn(
                    "flex flex-col items-center justify-center gap-0.5 rounded-xl py-1.5 min-h-[48px] text-[11px] font-medium transition-colors",
                    mobileSecondary.some((s) => pathname.startsWith(s.href))
                      ? "text-primary"
                      : "text-muted-foreground"
                  )}
                />
              }
            >
              <Menu className="h-5 w-5" />
              <span>More</span>
            </SheetTrigger>
            <SheetContent side="bottom" className="rounded-t-2xl pb-8">
              <SheetHeader>
                <SheetTitle>{t.appName}</SheetTitle>
              </SheetHeader>
              <div className="grid grid-cols-2 gap-3 px-4 pt-2">
                {mobileSecondary.map((item) => {
                  const Icon = item.icon;
                  const active = pathname.startsWith(item.href);
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => setMoreOpen(false)}
                      className={cn(
                        "flex items-center gap-3 rounded-xl border p-3.5 text-sm font-medium transition",
                        active
                          ? "border-primary/40 bg-primary/10 text-primary"
                          : "border-border bg-card/70 hover:bg-muted/50"
                      )}
                    >
                      <Icon className="h-5 w-5 shrink-0" />
                      <span>{item.label}</span>
                    </Link>
                  );
                })}
              </div>
            </SheetContent>
          </Sheet>
        </div>
      </nav>
    </div>
  );
}
