"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";

function crumbsFor(path: string): { href: string; label: string }[] {
  if (path === "/market") return [{ href: "/market", label: "Market" }];
  if (path.startsWith("/listing/")) {
    const id = path.split("/")[2] ?? "";
    return [
      { href: "/market", label: "Market" },
      { href: path, label: `Listing #${id}` },
    ];
  }
  if (path === "/create") return [{ href: "/create", label: "Sell" }];
  if (path === "/orders") return [{ href: "/orders", label: "Orders" }];
  if (path.startsWith("/order/")) {
    const id = path.split("/")[2] ?? "";
    return [
      { href: "/orders", label: "Orders" },
      { href: path, label: `Order #${id}` },
    ];
  }
  if (path === "/keys") return [{ href: "/keys", label: "Keys" }];
  if (path === "/demo") return [{ href: "/demo", label: "Outsider demo" }];
  return [{ href: path, label: path }];
}

function canGoBack(): boolean {
  if (typeof window === "undefined") return false;
  try {
    if (
      document.referrer &&
      new URL(document.referrer).origin === window.location.origin
    ) {
      return true;
    }
  } catch {
    // ignore malformed referrer
  }
  const idx = (window.history.state as { idx?: number } | null)?.idx;
  if (typeof idx === "number") return idx > 0;
  return false;
}

export function BackNav() {
  const router = useRouter();
  const path = usePathname();
  const crumbs = crumbsFor(path);
  // Market is the app's entry page (reached from "Open Loop"), so it has no Back.
  const showBack = path !== "/market";

  function goBack() {
    if (canGoBack()) router.back();
    else router.push("/market");
  }

  return (
    <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
      {showBack && (
        <button
          type="button"
          onClick={goBack}
          className="inline-flex items-center text-sm text-muted transition hover:text-accent-strong"
        >
          ← Back
        </button>
      )}
      <nav
        aria-label="Breadcrumb"
        className="ml-auto flex flex-wrap items-center gap-1.5 text-2xs text-faint"
      >
        <Link href="/" className="hover:text-accent-strong">
          Loop
        </Link>
        {crumbs.map((c) => (
          <span key={c.href} className="flex items-center gap-1.5">
            <span className="text-faint/50">/</span>
            <Link href={c.href} className="hover:text-accent-strong">
              {c.label}
            </Link>
          </span>
        ))}
      </nav>
    </div>
  );
}
