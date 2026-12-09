"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useId, useRef, useState, type ReactNode } from "react";
import { Icon } from "@/components/ui/icon";
import { authClient } from "@/lib/auth-client";
import { useCart } from "@/lib/cart";
import { publishedCatalogDomains } from "@/lib/catalog-taxonomy";
import { Brand } from "./brand";
import { usePublished } from "./published-provider";
import { ThemeToggle } from "./theme-toggle";

type Destination = { label: string; href?: string };

const works: Destination[] = [
  { label: "Overview", href: "/en/our-works" },
  { label: "Clients", href: "/en/our-works#clients" },
  { label: "Projects", href: "/en/projects" },
];

const info: Destination[] = [
  { label: "About Us", href: "/en/about" },
  { label: "Our Team" },
  { label: "Certificate" },
  { label: "Terms & Conditions", href: "/en/terms" },
  { label: "Privacy Policy", href: "/en/privacy" },
  { label: "Return Policy", href: "/en/return-policy" },
];

function matchesRoute(path: string, href: string) {
  return path === href || (href !== "/en" && path.startsWith(`${href}/`));
}

function Disclosure({ label, name, className = "", active, hover = false, iconOnly = false, children }: {
  label: ReactNode;
  name?: string;
  className?: string;
  active?: boolean;
  hover?: boolean;
  iconOnly?: boolean;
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
    document.addEventListener("pointerdown", dismiss);
    return () => document.removeEventListener("pointerdown", dismiss);
  }, [open]);

  return (
    <div
      className={`storefront-disclosure ${className}`}
      ref={root}
      onPointerEnter={(event) => {
        if (hover && event.pointerType === "mouse") setMode((current) => current === "open" ? current : "hover");
      }}
      onPointerLeave={() => {
        if (!root.current?.contains(document.activeElement)) {
          setMode((current) => current === "hover" ? null : current);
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
        <div className="storefront-disclosure-content">{children(() => setMode("restore-focus"), open)}</div>
      </div>
    </div>
  );
}

function ProductCategories({ close }: { close: () => void }) {
  const { categories, connected } = usePublished();
  const group = useId();
  const roots = connected ? publishedCatalogDomains(categories) : [];

  return (
    <>
      <Link href="/en/products" onNavigate={close}>All products</Link>
      {roots.length === 0 ? (
        <p className="storefront-nav-empty">No categories available yet</p>
      ) : (
        <ul className="storefront-categories">
          {roots.map(({ id, name, href, children }) => (
            <li key={id}>
              <Link href={href} onNavigate={close}>{name}</Link>
              {children.length > 0 && (
                <details name={group}>
                  <summary aria-label={`Subcategories for ${name}`}><Icon name="chevron" /></summary>
                  <ul className="storefront-subcategories">
                    {children.map(({ id, name, href }) => (
                      <li key={id}><Link href={href} onNavigate={close}>{name}</Link></li>
                    ))}
                  </ul>
                </details>
              )}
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
    <form className="storefront-search" role="search" aria-label="Product catalog" action="/en/products" onSubmit={(event) => {
      event.preventDefault();
      const term = query.trim();
      close();
      router.push(term ? `/en/products?${new URLSearchParams({ q: term })}` : "/en/products");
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
  const query = path === "/en/products" ? params.get("q") ?? "" : "";
  return <SearchForm key={query} initialQuery={query} close={close} />;
}

function Navigation({ path, close }: { path: string; close?: () => void }) {
  const mobile = Boolean(close);

  function link(label: string, href: string, dismiss = close) {
    return <Link href={href} aria-current={path === href ? "page" : undefined} onNavigate={dismiss}>{label}</Link>;
  }

  function group(label: string, destinations: Destination[]) {
    return (
      <Disclosure label={label} hover={!mobile} active={destinations.some(({ href }) => href && matchesRoute(path, href))}>
        {(dismiss) => destinations.map(({ label, href }) => href ? (
          <div key={label}>{link(label, href, close ?? dismiss)}</div>
        ) : (
          <span key={label} className="storefront-nav-unavailable" aria-disabled="true">{label}<small>Unavailable</small></span>
        ))}
      </Disclosure>
    );
  }

  return (
    <>
      {link("HOME", "/en")}
      <Disclosure label="PRODUCT" hover={!mobile} active={matchesRoute(path, "/en/products")}>
        {(dismiss) => <ProductCategories close={close ?? dismiss} />}
      </Disclosure>
      {link("SERVICE", "/en/services")}
      {group("OUR WORKS", works)}
      {link("CAREER", "/en/careers")}
      {link("CONTACT US", "/en/contact")}
      {group("INFO", info)}
    </>
  );
}

function QuoteCart({ active }: { active: boolean }) {
  const { products } = usePublished();
  const { items } = useCart();
  const publishedIds = new Set(products.filter(({ status }) => status === "published").map(({ slug }) => slug));
  const count = items.reduce((total, { id, quantity }) => total + (publishedIds.has(id) ? quantity : 0), 0);

  return (
    <Link href="/en/cart" className="storefront-cart" data-cart-target aria-current={active ? "page" : undefined}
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
    <Link className="storefront-account" href="/en/login" aria-label="Account">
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
  const user = data?.user;

  async function signOut() {
    setSigningOut(true);
    setSignOutError(false);
    try {
      const result = await authClient.signOut();
      if (!result.error) {
        window.location.replace("/en/login");
        return;
      }
    } catch {
      // The account menu stays open so the user can retry.
    }
    setSignOutError(true);
    setSigningOut(false);
  }

  if (!user) return <LoginLink />;

  return (
    <Disclosure className="storefront-account-menu" name="Account" iconOnly label={<Avatar name={user.name} image={user.image} />}>
      {(dismiss) => (
        <>
          <Link href="/en/account" prefetch={false} onNavigate={dismiss}>Dashboard / Portal</Link>
          <button type="button" disabled={signingOut} onClick={signOut}>
            {signingOut ? "Signing out…" : "Sign Out"}
          </button>
          {signOutError && <p className="storefront-nav-empty" role="alert">Couldn’t sign out. Try again.</p>}
        </>
      )}
    </Disclosure>
  );
}

export function Header() {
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
        <nav className="storefront-desktop-nav" aria-label="Primary navigation" key={path}><Navigation path={path} /></nav>
        <div className="storefront-nav-actions">
          <Disclosure key={`search:${path}`} className="storefront-search-menu" name="Search products" iconOnly label={<Icon name="search" />}>
            {(dismiss, searchOpen) => searchOpen && (
              <Suspense fallback={null}><ProductSearch close={dismiss} /></Suspense>
            )}
          </Disclosure>
          <ThemeToggle />
          <QuoteCart active={path === "/en/cart"} />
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
          {open && <nav aria-label="Mobile navigation"><Navigation path={path} close={close} /></nav>}
        </div>
      </dialog>
    </header>
  );
}
