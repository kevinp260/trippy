"use client";

import { LogOut, UserRound } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";

import { useAuth } from "./auth-provider";

const navigation = [
  { href: "/today", label: "Today" },
  { href: "/trips", label: "Trips" },
];

export function AppShell({
  title,
  subtitle,
  action,
  children,
}: {
  title: string;
  subtitle?: React.ReactNode;
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, logout } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const avatarLabel = useMemo(() => {
    const first = user?.first_name?.trim()?.[0] ?? user?.username?.trim()?.[0] ?? "T";
    const last = user?.last_name?.trim()?.[0] ?? "";
    return `${first}${last}`.toUpperCase();
  }, [user?.first_name, user?.last_name, user?.username]);

  useEffect(() => {
    function handlePointerDown(event: MouseEvent) {
      if (!menuRef.current?.contains(event.target as Node)) {
        setMenuOpen(false);
      }
    }

    document.addEventListener("mousedown", handlePointerDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
    };
  }, []);

  useEffect(() => {
    router.prefetch("/today");
    router.prefetch("/trips");
  }, [router]);

  async function handleLogout() {
    setMenuOpen(false);
    await logout();
    router.replace("/login");
  }

  return (
    <div className="app-shell">
      <header className="app-header">
        <div className="app-header-inner">
          <Link className="brand-mark" href="/trips">
            Tripline
          </Link>
          <nav className="top-nav">
            {navigation.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className={`nav-link ${pathname.startsWith(item.href) ? "active" : ""}`}
              >
                {item.label}
              </Link>
            ))}
          </nav>
          <div className="profile-menu" ref={menuRef}>
            <button
              aria-expanded={menuOpen}
              aria-haspopup="menu"
              className="profile-avatar-button"
              onClick={() => setMenuOpen((current) => !current)}
              type="button"
            >
              <span className="profile-avatar">{avatarLabel}</span>
              <span className="profile-avatar-name">{user?.username ?? "Traveler"}</span>
            </button>
            {menuOpen ? (
              <div className="profile-menu-popover" role="menu">
                <div className="profile-menu-header">
                  <span className="profile-menu-icon">
                    <UserRound size={16} />
                  </span>
                  <div>
                    <strong>{user?.username ?? "Traveler"}</strong>
                    <p>{user?.email}</p>
                  </div>
                </div>
                <button className="profile-menu-action" onClick={handleLogout} type="button">
                  <LogOut size={16} />
                  Log out
                </button>
              </div>
            ) : null}
          </div>
        </div>
      </header>

      <main className="page-shell app-main">
        <section className="page-heading">
          <div className="page-heading-top">
            <div className="page-heading-copy">
              <h1>{title}</h1>
            </div>
            {action ? <div className="page-heading-action">{action}</div> : null}
          </div>
          {subtitle ? <div className="page-subtitle">{subtitle}</div> : null}
        </section>
        {children}
      </main>
    </div>
  );
}
