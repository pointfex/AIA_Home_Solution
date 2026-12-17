"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useId, useRef, useState, type ReactNode } from "react";
import { Icon } from "@/components/ui/icon";
import type { IconName } from "@/components/ui/icon";
import { authClient } from "@/lib/auth-client";
import { clearAdminApiCache } from "@/lib/admin/api-cache";
import { useCart } from "@/lib/cart";
import type { InfoNavigation } from "@/lib/info-content";
import { href, type Locale } from "@/lib/i18n";
import { publishedCatalogDomains } from "@/lib/catalog-taxonomy";
import { Brand } from "./brand";
import { usePublished } from "./published-provider";
import { ThemeToggle } from "./theme-toggle";

type Destination = { label: string; href: string; icon: IconName; description: string };

const workDestinations = (locale: Locale): Destination[] => {
  const base = href(locale, "our-works");
  return [
    { label: "Overview", href: `${base}?view=overview#overview`, icon: "dashboard", description: "Combined portfolio & highlights" },
    { label: "Projects", href: `${base}?view=projects#projects`, icon: "architecture", description: "Completed smart & lighting works" },
    { label: "Clients", href: `${base}?view=clients#clients`, icon: "users", description: "Residences & organizations served" },
    { label: "Partners", href: `${base}?view=partners#partners`, icon: "globe", description: "Authorized brands & tech allies" },
  ];
};

const infoDescriptions: Record<string, string> = {
  about: "Company story & engineering approach",
  "our-team": "Leadership & technical specialists",
  certificate: "Credentials, standards & compliance",
  terms: "Quotation & service terms",
  privacy: "Data & privacy protection",
  "return-policy": "Warranty, exchanges & returns",
};

function matchesRoute(path: string, href: string) {
  return path === href || (href !== "/" && path.startsWith(`${href}/`));
}

function Disclosure({ label, name, className = "", active, lang, hover = false, iconOnly = false, menuHeading, children }: {
  label: ReactNode;
  name?: string;
  className?: string;
  active?: boolean;
  lang?: string;
  hover?: boolean;
  iconOnly?: boolean;
  menuHeading?: { label: string; href: string; title: string; subtitle: string; onNavigate?: () => void; current?: boolean };
  children: (close: () => void, open: boolean) => ReactNode;
}) {
  const [mode, setMode] = useState<"hover" | "open" | "restore-focus" | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const id = useId();
  const open = mode === "hover" || mode === "open";

  useEffect(() => {
    if (mode === "restore-focus") trigger.current?.focus({ preventScroll: true });
  }, [mode]);

  useEffect(() => {
    if (!open) return;
    function dismiss(event: PointerEvent) {
      if (event.target instanceof Node && !root.current?.contains(event.target)) setMode(null);
    }
    function escape(event: KeyboardEvent) {
      if (event.key === "Escape" && !event.defaultPrevented) setMode(null);
    }
    document.addEventListener("pointerdown", dismiss);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", dismiss);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);

  return (
    <div
      className={`storefront-disclosure ${className}`}
      ref={root}
      lang={lang}
      onPointerEnter={(event) => {
        if (hover && event.pointerType === "mouse") setMode((current) => current === "open" ? current : "hover");
      }}
      onPointerLeave={() => {
        if (!root.current?.contains(document.activeElement)) {
          setMode((current) => current === "hover" || current === "restore-focus" ? null : current);
        }
      }}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setMode(null);
      }}
      onKeyDown={(event) => {
        if (!open || event.key !== "Escape") return;
        event.preventDefault();
        event.stopPropagation();
        setMode("restore-focus");
      }}
    >
      <button
        ref={trigger}
        type="button"
        className={iconOnly ? "storefront-disclosure-trigger storefront-icon-only" : "storefront-disclosure-trigger"}
        aria-label={name}
        aria-expanded={open}
        aria-controls={id}
        data-active={active || undefined}
        onClick={() => setMode((current) => current === "open" ? null : "open")}
      >
        {label} {!iconOnly && <Icon name="chevron" />}
      </button>
      <div id={id} className="storefront-disclosure-panel" data-open={open} hidden={!open}>
        <div className="storefront-disclosure-content">
          {menuHeading && <Link className="storefront-disclosure-heading" href={menuHeading.href}
            aria-current={menuHeading.current ? "page" : undefined}
            onNavigate={menuHeading.onNavigate ?? (() => setMode("restore-focus"))}>
            <span className="storefront-disclosure-heading-copy"><strong>{menuHeading.title}</strong><small>{menuHeading.subtitle}</small></span>
            <span className="storefront-disclosure-heading-action">{menuHeading.label}<Icon name="arrow" /></span>
          </Link>}
          {children(() => setMode("restore-focus"), open)}
        </div>
      </div>
    </div>
  );
}

function ProductCategories({ close }: { close: () => void }) {
  const { categories, connected } = usePublished();
  const path = usePathname();
  const searchParams = useSearchParams();
  const activeCategory = path === "/products" ? searchParams.get("category") : null;
  const roots = connected ? publishedCatalogDomains(categories) : [];
  const categoryIcons: Record<string, IconName> = {
    lighting: "spark",
    automation: "controls",
    access: "lock",
    switches: "settings",
    sensors: "eye",
    security: "camera",
    audio: "audio",
    outdoor: "globe",
  };

  return (
    <>
      {roots.length === 0 ? (
        <p className="storefront-nav-empty">No categories available yet</p>
      ) : (
        <ul className="storefront-product-menu-grid">
          {roots.map(({ id, name, href, children }) => (
            <li key={id}>
              <Link className="storefront-product-menu-parent" href={href} aria-current={activeCategory === id ? "page" : undefined} onNavigate={close}>
                <span className="storefront-product-menu-icon"><Icon name={categoryIcons[id] ?? "box"} /></span>
                <span className="storefront-product-menu-title">{name}</span>
              </Link>
              {children.length > 0 && <ul>{children.map(({ id: childId, name: childName, href: childHref }) => (
                <li key={childId}><Link href={childHref} aria-current={activeCategory === childId ? "page" : undefined} onNavigate={close}>{childName}</Link></li>
              ))}</ul>}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

function SearchForm({ initialQuery, close }: { initialQuery: string; close: () => void }) {
  const router = useRouter();
  const [query, setQuery] = useState(initialQuery);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    input.current?.focus({ preventScroll: true });
  }, []);

  return (
    <form className="storefront-search" role="search" aria-label="Product catalog" action="/products" onSubmit={(event) => {
      event.preventDefault();
      const term = query.trim();
      close();
      router.push(term ? `/products?${new URLSearchParams({ q: term })}` : "/products");
    }}>
      <input ref={input} name="q" type="search" aria-label="Search products" placeholder="Search products"
        value={query} onChange={(event) => setQuery(event.target.value)} />
      {query && (
        <button type="button" aria-label="Clear search" onClick={() => {
          setQuery("");
          input.current?.focus();
        }}><Icon name="close" /></button>
      )}
      <button type="submit" className="storefront-search-submit">Search</button>
    </form>
  );
}

function ProductSearch({ close }: { close: () => void }) {
  const path = usePathname();
  const params = useSearchParams();
  const query = path === "/products" ? params.get("q") ?? "" : "";
  return <SearchForm key={query} initialQuery={query} close={close} />;
}

function Navigation({ path, info, close }: { path: string; info: InfoNavigation; close?: () => void }) {
  const mobile = Boolean(close);
  const searchParams = useSearchParams();
  const activeWorkView = searchParams.get("view") ?? "overview";

  function link(label: string, href: string, dismiss = close) {
    return <Link href={href} aria-current={path === href ? "page" : undefined} onNavigate={dismiss}>{label}</Link>;
  }

  function group(label: string, destinations: Destination[]) {
    return (
      <Disclosure className="storefront-primary-disclosure storefront-works-disclosure" label={label} hover={!mobile}
        menuHeading={{ label: "All Our Works", title: "Our Works", subtitle: "Explore projects, clients, and partners", href: href(info.locale, "our-works"), onNavigate: close, current: path === "/our-works" }}
        active={destinations.some(({ href }) => matchesRoute(path, href))}>
        {(dismiss) => <ul className="storefront-menu-link-grid storefront-works-menu-grid">{destinations.map(({ label, href, icon, description }) => (
          <li key={href}>
            <Link className="storefront-works-menu-card" href={href} aria-current={path === href.split("?")[0] && activeWorkView === label.toLowerCase() ? "page" : undefined} onNavigate={close ?? dismiss}>
              <span className="storefront-works-menu-icon"><Icon name={icon} /></span>
              <span className="storefront-works-menu-copy"><strong>{label}</strong><small>{description}</small></span>
            </Link>
          </li>
        ))}</ul>}
      </Disclosure>
    );
  }

  return (
    <>
      {link("Home", "/")}
      <Disclosure className="storefront-primary-disclosure storefront-products-disclosure" label="Products" hover={!mobile}
        menuHeading={{ label: "All Products", title: "Products", subtitle: "Explore lighting, automation, and connected living", href: "/products", onNavigate: close }}
        active={matchesRoute(path, "/products")}>
        {(dismiss) => <ProductCategories close={close ?? dismiss} />}
      </Disclosure>
      {link("Services", "/services")}
      {group("Our Works", workDestinations(info.locale))}
      {link("Careers", "/careers")}
      {link("Contact", "/contact")}
      <Disclosure className="storefront-primary-disclosure storefront-info-disclosure" lang={info.locale}
        menuHeading={{ label: "All Info", title: "Company Information", subtitle: "Our story, credentials, and policies", href: info.href, onNavigate: close, current: path === info.href }}
        label={<span>{info.label}</span>} hover={!mobile} active={matchesRoute(path, info.href)}>
        {(dismiss) => (
          <>
            <div className="storefront-info-groups">
              {info.groups.map(group => (
                <div key={group.id}>
                  <p>{group.label}</p>
                  <ul>
                    {group.links.map(item => (
                      <li key={item.href}>
                        <Link href={item.href} aria-current={path === item.href ? "page" : undefined} onNavigate={close ?? dismiss}>
                          <span className="storefront-info-menu-icon"><Icon name={item.icon} /></span>
                          <span className="storefront-info-link-copy"><strong>{item.label}</strong><small>{infoDescriptions[item.slug]}</small></span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </>
        )}
      </Disclosure>
    </>
  );
}

function QuoteCart({ active }: { active: boolean }) {
  const { products } = usePublished();
  const { items } = useCart();
  const publishedIds = new Set(products.filter(({ status }) => status === "published").map(({ slug }) => slug));
  const count = items.reduce((total, { id, quantity }) => total + (publishedIds.has(id) ? quantity : 0), 0);

  return (
    <Link href="/cart" className="storefront-cart" data-cart-target aria-current={active ? "page" : undefined}
      aria-label={`Quotation cart, ${count} ${count === 1 ? "item" : "items"}`}>
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M4 8h16l1 13H3L4 8Zm4 1V6a4 4 0 0 1 8 0v3" />
      </svg>
      <span className="storefront-cart-count" aria-live="polite">{count > 99 ? "99+" : count}</span>
    </Link>
  );
}

function LoginLink() {
  return (
    <Link className="storefront-account" href="/login" aria-label="Sign in or create an account">
      <Icon name="user" />
    </Link>
  );
}

function Avatar({ name, image }: { name: string; image?: string | null }) {
  const [failedImage, setFailedImage] = useState<string>();
  const initials = name.trim().split(/\s+/).slice(0, 2).map((word) => Array.from(word)[0]).join("").toUpperCase();
  return (
    <span className="storefront-avatar" aria-hidden="true">
      {initials || <Icon name="user" />}
      {image?.startsWith("https://") && image !== failedImage && (
        // The session supplies the photo origin, so load it directly without a referrer.
        // eslint-disable-next-line @next/next/no-img-element
        <img src={image} alt="" width={28} height={28} referrerPolicy="no-referrer" onError={() => setFailedImage(image)} />
      )}
    </span>
  );
}

function ConnectedAccount() {
  const { data } = authClient.useSession();
  const [signingOut, setSigningOut] = useState(false);
  const [signOutError, setSignOutError] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const confirmDialog = useRef<HTMLDialogElement>(null);
  const signOutButton = useRef<HTMLButtonElement>(null);
  const confirmTitle = useId();
  const confirmMessage = useId();
  const user = data?.user;

  useEffect(() => {
    const node = confirmDialog.current;
    if (!node) return;
    if (confirmOpen && !node.open) node.showModal();
    else if (!confirmOpen && node.open) node.close();
  }, [confirmOpen]);

  async function signOut() {
    setSigningOut(true);
    setSignOutError(false);
    try {
      const result = await authClient.signOut();
      if (!result.error) {
        clearAdminApiCache();
        window.location.replace("/login");
        return;
      }
    } catch {
      // The account menu stays open so the user can retry.
    }
    setSignOutError(true);
    setSigningOut(false);
    setConfirmOpen(false);
  }

  if (!user) return <LoginLink />;

  return (
    <Disclosure className="storefront-account-menu" name="Account" iconOnly label={<Avatar name={user.name} image={user.image} />}>
      {(dismiss) => (
        <>
          <Link className="storefront-account-dashboard" href="/account" prefetch={false} onNavigate={dismiss}>
            <Icon name="dashboard" /><span>Dashboard / Portal</span><Icon name="arrow" />
          </Link>
          <button ref={signOutButton} type="button" className="storefront-account-signout" disabled={signingOut} onClick={() => setConfirmOpen(true)}>
            <Icon name="diagonal" />
            <span>{signingOut ? "Signing out…" : "Sign Out"}</span>
          </button>
          {signOutError && <p className="storefront-nav-empty" role="alert">Couldn’t sign out. Try again.</p>}
          <dialog
            ref={confirmDialog}
            className="storefront-signout-dialog"
            aria-labelledby={confirmTitle}
            aria-describedby={confirmMessage}
            onCancel={() => setConfirmOpen(false)}
            onClose={() => {
              setConfirmOpen(false);
              signOutButton.current?.focus({ preventScroll: true });
            }}
            onClick={(event) => {
              if (event.target === event.currentTarget) event.currentTarget.close();
            }}
          >
            <header>
              <h2 id={confirmTitle}>Sign out of your account?</h2>
              <p id={confirmMessage}>Are you sure you want to sign out? You will need to sign in again to access your workspace.</p>
            </header>
            <footer className="storefront-signout-actions">
              <button type="button" className="storefront-signout-cancel" autoFocus onClick={() => confirmDialog.current?.close()}>Cancel</button>
              <button type="button" className="storefront-signout-confirm" disabled={signingOut} onClick={() => void signOut()}>
                {signingOut ? "Signing out…" : "Sign Out"}
              </button>
            </footer>
          </dialog>
        </>
      )}
    </Disclosure>
  );
}

export function Header({ info }: { info: InfoNavigation }) {
  const { company, connected } = usePublished();
  const customLogo = company.logos.header.light.src === company.logos.header.dark.src;
  const path = usePathname();
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const drawerId = useId();
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const close = () => dialog.current?.close();

  useEffect(() => {
    const desktop = window.matchMedia("(min-width: 1024px)");
    function dismissOnDesktop() {
      if (desktop.matches) dialog.current?.close();
    }
    function updateScroll() {
      setScrolled(window.scrollY > 0);
    }
    updateScroll();
    desktop.addEventListener("change", dismissOnDesktop);
    window.addEventListener("scroll", updateScroll, { passive: true });
    return () => {
      desktop.removeEventListener("change", dismissOnDesktop);
      window.removeEventListener("scroll", updateScroll);
    };
  }, []);

  useEffect(() => {
    dialog.current?.close();
  }, [path]);

  return (
    <header className="storefront-header" lang="en" data-scrolled={scrolled} data-custom-logo={customLogo || undefined}>
      <div className="storefront-wrap storefront-nav-row">
        <Brand locale="en" appearance="theme" />
        <nav className="storefront-desktop-nav" aria-label="Primary navigation" key={path}><Navigation path={path} info={info} /></nav>
        <div className="storefront-nav-actions">
          <Disclosure key={`search:${path}`} className="storefront-search-menu" name="Search products" iconOnly label={<Icon name="search" />}>
            {(dismiss, searchOpen) => searchOpen && (
              <Suspense fallback={null}><ProductSearch close={dismiss} /></Suspense>
            )}
          </Disclosure>
          <ThemeToggle />
          <QuoteCart active={path === "/cart"} />
          {connected ? <ConnectedAccount key={`account:${path}`} /> : <LoginLink />}
          <button className="storefront-menu-trigger" type="button" ref={trigger}
            aria-label="Open menu" aria-haspopup="dialog" aria-expanded={open}
            aria-controls={drawerId} onClick={() => {
              dialog.current?.showModal();
              setOpen(true);
            }}>
            <Icon name="menu" />
          </button>
        </div>
      </div>
      <dialog
        ref={dialog}
        id={drawerId}
        className="storefront-drawer"
        aria-labelledby={`${drawerId}-title`}
        onClose={() => {
          setOpen(false);
          trigger.current?.focus({ preventScroll: true });
        }}
        onClick={(event) => {
          if (event.target === event.currentTarget) close();
        }}
      >
        <div className="storefront-drawer-content">
          <div className="storefront-drawer-head">
            <h2 id={`${drawerId}-title`}>Menu</h2>
            <div className="storefront-drawer-actions">
              <button type="button" aria-label="Close menu" onClick={close}><Icon name="close" /></button>
            </div>
          </div>
          {open && <nav aria-label="Mobile navigation"><Navigation path={path} info={info} close={close} /></nav>}
        </div>
      </dialog>
    </header>
  );
}
