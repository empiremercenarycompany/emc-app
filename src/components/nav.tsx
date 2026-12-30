"use client";

import Link, { useLinkStatus } from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useCodexOverlay, useHelpMode } from "@/components/codex-provider";
import { LineIcon } from "@/components/icons";
import { SMALL_LOGO } from "@/components/logo-slot";
import { ThemeToggle } from "@/components/theme-toggle";
import { TourReplay } from "@/components/tour";
import { signOut } from "@/lib/actions/staff";
import { isPrimaryTabActive, PRIMARY_TABS, type PrimaryTabIcon } from "@/lib/nav";
import { roleMayOpen } from "@/lib/access";
import { isDmOrAdmin, isLogApprover, isStaff, type AppRole } from "@/lib/types";

type Item = { href: string; label: string };

function menuGroups(role: AppRole | null): { title: string; items: Item[] }[] {
  const staff: Item[] = [];
  if (roleMayOpen(role, "/dm/live")) staff.push({ href: "/dm/live", label: "Run a table" });
  if (isDmOrAdmin(role)) staff.push({ href: "/dm", label: "Table" });
  if (isStaff(role)) staff.push({ href: "/dm/signups", label: "Sign-ups" });
  if (isStaff(role)) staff.push({ href: "/muster", label: "Table Muster" });
  if (isLogApprover(role)) staff.push({ href: "/trainer", label: "Trainer" });
  if (isStaff(role)) staff.push({ href: "/notes", label: "Notes" });
  const groups = [
    {
      title: "Play",
      items: [
        { href: "/missions", label: "Missions" },
        { href: "/schedule", label: "Schedule" },
        { href: "/dice", label: "Dice" },
      ],
    },
    {
      title: "Train",
      items: [
        { href: "/work", label: "Work" },
        { href: "/journal", label: "Journal" },
        { href: "/check-in", label: "Friday check-in" },
        { href: "/library", label: "Library" },
      ],
    },
    {
      title: "Company",
      items: [
        { href: "/squad", label: "Squad" },
        { href: "/heroes", label: "Hall of Heroes" },
        { href: "/documents", label: "Notices" },
        { href: "/gazette", label: "Gazette" },
        { href: "/sirath", label: "The Sirath" },
        { href: "/codex", label: "Help & Rules" },
        { href: "/about", label: "About" },
        { href: "/codex#faq", label: "Help & FAQ" },
      ],
    },
    {
      title: "Profile",
      items: [{ href: "/profile", label: "Profile" }],
    },
  ];
  if (staff.length > 0) groups.push({ title: "Staff", items: staff });
  return groups;
}

const FOCUSABLE =
  'a[href], button:not([disabled]), textarea, input, select, [tabindex]:not([tabindex="-1"])';

export function SiteNav({
  signedIn,
  role,
  displayName,
  roleLabel,
  sirathNew = 0,
}: {
  signedIn: boolean;
  role: AppRole | null;
  displayName: string | null;
  roleLabel: string | null;
  sirathNew?: number;
}) {
  const pathname = usePathname();
  const sirathBadge = pathname.startsWith("/sirath") ? 0 : sirathNew;
  const [open, setOpen] = useState(false);
  const help = useHelpMode();
  const codex = useCodexOverlay();
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("menu") !== "1") return;
    setOpen(true);
    params.delete("menu");
    const query = params.toString();
    window.history.replaceState(null, "", `${window.location.pathname}${query ? `?${query}` : ""}`);
  }, [pathname]);

  useEffect(() => {
    if (!open) return;
    const dialog = menuRef.current;
    const previously = document.activeElement instanceof HTMLElement ? document.activeElement : menuButtonRef.current;
    const focusables = () =>
      [...(dialog?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? [])].filter(
        (node) => !node.hasAttribute("disabled") && node.tabIndex !== -1,
      );
    const first = focusables()[0];
    first?.focus();

    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        setOpen(false);
        return;
      }
      if (event.key !== "Tab" || !dialog) return;
      const items = focusables();
      if (items.length === 0) return;
      const firstItem = items[0];
      const lastItem = items[items.length - 1];
      if (event.shiftKey && document.activeElement === firstItem) {
        event.preventDefault();
        lastItem.focus();
      } else if (!event.shiftKey && document.activeElement === lastItem) {
        event.preventDefault();
        firstItem.focus();
      }
    }

    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      previously?.focus();
    };
  }, [open]);

  if (pathname === "/sign-in") return null;

  return (
    <>
      <header className="app-header">
        <Link href="/" className="brand-lockup">
          {/* Compact approved mark. The full master stays on sign-in, About, and splash. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={SMALL_LOGO} alt="" />
          The Company
        </Link>
        <div className="header-tools" data-tour="wayfinding">
          <button
            type="button"
            className="icon-round"
            aria-pressed={help.help}
            aria-label={help.help ? "Explain words is on" : "Explain words"}
            onClick={help.toggle}
          >
            ?
          </button>
          <button
            ref={menuButtonRef}
            type="button"
            className="icon-round"
            aria-label="Menu"
            aria-expanded={open}
            aria-controls="company-menu"
            onClick={() => setOpen(true)}
          >
            <LineIcon name="menu" />
          </button>
        </div>
      </header>
      {help.help ? (
        <p className="help-banner">
          Explain words is on. Bronze-outlined words open a plain meaning. Tap one, or{" "}
          <button type="button" className="help-banner-link" onClick={() => codex.openCodex("")}>
            open Help & Rules
          </button>
          .
        </p>
      ) : null}
      {open ? (
        <div
          ref={menuRef}
          id="company-menu"
          className="menu-overlay"
          role="dialog"
          aria-modal="true"
          aria-label="Menu"
        >
          <div className="mx-auto flex w-full max-w-lg flex-col gap-6">
            <ThemeToggle />
            <p className="recruit-name">
              {displayName?.trim() || "Recruit"}
              {roleLabel ? ` · ${roleLabel}` : ""}
            </p>
            {menuGroups(role).map((group) => (
              <section key={group.title}>
                <h2>{group.title}</h2>
                <div className="mt-2 flex flex-col">
                  {group.items.map((item) => (
                    <Link key={item.href} href={item.href} onClick={() => setOpen(false)}>
                      {item.label}
                    </Link>
                  ))}
                  {group.title === "Company" ? <TourReplay onStart={() => setOpen(false)} /> : null}
                </div>
              </section>
            ))}
            <button
              className="secondary"
              type="button"
              onClick={() => {
                setOpen(false);
                window.dispatchEvent(new Event("emc-open-feedback"));
              }}
            >
              Send feedback
            </button>
            {signedIn ? (
              <form action={signOut}>
                <button className="secondary" type="submit">
                  Sign out
                </button>
              </form>
            ) : (
              <Link href="/sign-in" className="button" onClick={() => setOpen(false)}>
                Sign in
              </Link>
            )}
            <button className="secondary" type="button" onClick={() => setOpen(false)}>
              Close
            </button>
          </div>
        </div>
      ) : null}
      <nav className="tab-bar fixed inset-x-0 bottom-0 z-10 border-t border-[rgba(210,176,122,0.3)] bg-char">
        <div className="mx-auto grid max-w-lg grid-cols-5">
          {PRIMARY_TABS.map((item) => {
            const active = isPrimaryTabActive(item.href, pathname);
            return (
              <Link
                key={item.href}
                href={item.href}
                prefetch
                aria-current={active ? "page" : undefined}
                className={`tab-link flex min-h-11 flex-col items-center justify-center px-1 py-2 text-center ${active ? "text-parchment" : "text-mute"}`}
              >
                <TabBody icon={item.icon} label={item.label} active={active} badge={item.href === "/world" ? sirathBadge : 0} />
              </Link>
            );
          })}
        </div>
      </nav>
    </>
  );
}

function TabBody({
  icon,
  label,
  active,
  badge = 0,
}: {
  icon: PrimaryTabIcon;
  label: string;
  active: boolean;
  badge?: number;
}) {
  const { pending } = useLinkStatus();
  return (
    <>
      <span className={`relative ${active ? "text-bronze" : "text-mute"}`}>
        {pending ? <span className="spinner" aria-hidden="true" /> : <LineIcon name={icon} />}
        {badge > 0 ? (
          <span className="menu-badge" aria-label={`${badge} new in The Sirath`}>
            {badge}
          </span>
        ) : null}
      </span>
      {label}
      {pending ? <span className="sr-only">Opening the gates...</span> : null}
    </>
  );
}
