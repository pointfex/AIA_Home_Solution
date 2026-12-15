"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { createContext, Suspense, useContext, useEffect, useId, useRef, useState, type Dispatch, type ReactNode, type SetStateAction } from "react";
import { Icon } from "@/components/ui/icon";
import { authClient } from "@/lib/auth-client";
import { useCart } from "@/lib/cart";
import type { InfoNavigation } from "@/lib/info-content";
import { publishedCatalogDomains } from "@/lib/catalog-taxonomy";
import { Brand } from "./brand";
import { usePublished } from "./published-provider";
import { ThemeToggle } from "./theme-toggle";

const works = [
  { label: "Overview", href: "/our-works" },
  { label: "Clients", href: "/our-works?view=clients#clients" },
  { label: "Projects", href: "/our-works?view=projects#projects" },
];

function matchesRoute(path: string, href: string) {
  return path === href || (href !== "/" && path.startsWith(`${href}/`));
}

type OpenDisclosure = { id: string; mode: "hover" | "pinned" | "restore-focus" } | null;
const DisclosureContext = createContext<{
  disclosure: OpenDisclosure;
  setDisclosure: Dispatch<SetStateAction<OpenDisclosure>>;
} | null>(null);

function Disclosure({ label, name, className = "", active, lang, hover = false, inline = false, iconOnly = false, children }: {
  label: ReactNode;
  name?: string;
  className?: string;
  active?: boolean;
  lang?: string;
  hover?: boolean;
  inline?: boolean;
  iconOnly?: boolean;
  children: (close: () => void, open: boolean) => ReactNode;
}) {
  const { disclosure, setDisclosure } = useContext(DisclosureContext)!;
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const id = useId();
  const mode = disclosure?.id === id ? disclosure.mode : null;
  const open = mode === "hover" || mode === "pinned";

  useEffect(() => {
    if (mode === "restore-focus") trigger.current?.focus({ preventScroll: true });
  }, [mode]);

  function closeAndFocus() {
    setDisclosure(current => current?.id === id ? { id, mode: "restore-focus" } : current);
  }

  useEffect(() => {
    if (!open || inline) return;
    function dismiss(event: PointerEvent) {
      if (event.target instanceof Node && !root.current?.contains(event.target)) {
        setDisclosure(current => current?.id === id ? null : current);
      }
    }
    function escape(event: KeyboardEvent) {
      if (event.key === "Escape" && !event.defaultPrevented) {
        setDisclosure(current => current?.id === id ? null : current);
      }
    }
    document.addEventListener("pointerdown", dismiss);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", dismiss);
      document.removeEventListener("keydown", escape);
    };
  }, [id, inline, open, setDisclosure]);

  return (
    <div
      className={`storefront-disclosure ${className}`}
      ref={root}
      lang={lang}
      onPointerEnter={(event) => {
        if (hover && event.pointerType === "mouse") {
          setDisclosure(current => current?.mode === "pinned" ? current : { id, mode: "hover" });
        }
      }}
      onPointerLeave={() => {
        if (!root.current?.contains(document.activeElement)) {
          setDisclosure(current => current?.id === id && current.mode === "hover" ? null : current);
        }
      }}
      onBlur={(event) => {
        if (!inline && !event.currentTarget.contains(event.relatedTarget)) {
          setDisclosure(current => current?.id === id ? null : current);
        }
      }}
      onFocus={(event) => {
        if (open && !trigger.current?.contains(event.target)) {
          setDisclosure(current => current?.id === id && current.mode === "hover" ? { id, mode: "pinned" } : current);
        }
      }}
      onKeyDown={(event) => {
        if (!open || event.key !== "Escape") return;
        event.preventDefault();
        event.stopPropagation();
        closeAndFocus();
      }}
    >
      <button
        ref={trigger}
        type="button"
        className={iconOnly ? "storefront-disclosure-trigger storefront-icon-only" : "storefront-disclosure-trigger"}
        aria-label={name}
        title={name}
        aria-expanded={open}
        aria-controls={id}
        data-active={active || undefined}
        onClick={() => setDisclosure(current => current?.id === id && current.mode === "pinned" ? null : { id, mode: "pinned" })}
      >
        {label} {!iconOnly && <Icon name="chevron" />}
      </button>
      <div id={id} className="storefront-disclosure-panel" data-open={open} hidden={!open}>
        <div className="storefront-disclosure-content">{children(closeAndFocus, open)}</div>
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
      <Link className="storefront-nav-overview" href="/products" onNavigate={close}>All products <Icon name="arrow" /></Link>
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

  function link(label: string, href: string, dismiss = close) {
    return <Link href={href} data-active={matchesRoute(path, href) || undefined}
      aria-current={path === href ? "page" : undefined} onNavigate={dismiss}>{label}</Link>;
  }

  return (
    <>
      {link("Home", "/")}
      <Disclosure className="storefront-product-disclosure" label="Product" hover={!mobile} inline={mobile} active={matchesRoute(path, "/products")}>
        {(dismiss) => <ProductCategories close={close ?? dismiss} />}
      </Disclosure>
      {link("Service", "/services")}
      <Disclosure label="Our Works" hover={!mobile} inline={mobile} active={matchesRoute(path, "/our-works") || matchesRoute(path, "/projects")}>
        {(dismiss) => works.map(({ label, href }) => (
          <Link key={href} href={href} onNavigate={close ?? dismiss}>{label}</Link>
        ))}
      </Disclosure>
      {link("Career", "/careers")}
      {link("Contact Us", "/contact")}
      <Disclosure className="storefront-info-disclosure" lang={info.locale}
        label={<span>{info.label}</span>} hover={!mobile} inline={mobile} active={matchesRoute(path, info.href)}>
        {(dismiss) => (
          <>
            <Link className="storefront-nav-overview" href={info.href} aria-current={path === info.href ? "page" : undefined}
              onNavigate={close ?? dismiss}>
              <span>{info.overview}</span><Icon name="arrow" />
            </Link>
            <div className="storefront-info-groups">
              {info.groups.map(group => (
                <div key={group.id}>
                  <p>{group.label}</p>
                  <ul>
                    {group.links.map(item => (
                      <li key={item.href}>
                        <Link href={item.href} aria-current={path === item.href ? "page" : undefined} onNavigate={close ?? dismiss}>
                          <Icon name={item.icon} /><span>{item.label}</span>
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
      title="Quotation cart"
      aria-label={`Quotation cart, ${count} ${count === 1 ? "item" : "items"}`}>
      <Icon name="cart" />
      <span className="storefront-cart-count" data-empty={count === 0} aria-live="polite">{count > 99 ? "99+" : count}</span>
    </Link>
  );
}

function LoginLink() {
  return (
    <Link className="storefront-account" href="/login" title="Sign in or create an account" aria-label="Sign in or create an account">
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
        window.location.replace("/login");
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
          <Link href="/account" prefetch={false} onNavigate={dismiss}>Dashboard / Portal</Link>
          <button type="button" disabled={signingOut} onClick={signOut}>
            {signingOut ? "Signing out…" : "Sign Out"}
          </button>
          {signOutError && <p className="storefront-nav-empty" role="alert">Couldn’t sign out. Try again.</p>}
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
  const drawerClose = useRef<HTMLButtonElement>(null);
  const drawerId = useId();
  const [drawerPath, setDrawerPath] = useState<string | null>(null);
  const [disclosure, setDisclosure] = useState<OpenDisclosure>(null);
  const [previousPath, setPreviousPath] = useState(path);
  if (path !== previousPath) {
    setPreviousPath(path);
    setDisclosure(null);
  }
  const open = drawerPath === path;
  const [scrolled, setScrolled] = useState(false);
  const close = () => dialog.current?.close();

  useEffect(() => {
    const desktop = window.matchMedia("(min-width: 1024px)");
    function resetMenus() {
      setDisclosure(null);
      if (desktop.matches) dialog.current?.close();
    }
    function updateScroll() {
      setScrolled(window.scrollY > 0);
    }
    updateScroll();
    desktop.addEventListener("change", resetMenus);
    window.addEventListener("scroll", updateScroll, { passive: true });
    return () => {
      desktop.removeEventListener("change", resetMenus);
      window.removeEventListener("scroll", updateScroll);
    };
  }, []);

  useEffect(() => {
    dialog.current?.close();
  }, [path]);

  return (
    <header className="storefront-header" lang="en" data-scrolled={scrolled} data-custom-logo={customLogo || undefined}>
      <DisclosureContext.Provider value={{ disclosure, setDisclosure }}>
        <div className="storefront-wrap storefront-nav-row">
          <Brand locale="en" appearance="theme" />
          <nav className="storefront-desktop-nav" aria-label="Primary navigation"><Navigation path={path} info={info} /></nav>
          <div className="storefront-nav-actions">
            <Disclosure className="storefront-search-menu" name="Search products" iconOnly label={<Icon name="search" />}>
              {(dismiss, searchOpen) => searchOpen && (
                <Suspense fallback={null}><ProductSearch close={dismiss} /></Suspense>
              )}
            </Disclosure>
            <ThemeToggle className="storefront-desktop-theme" />
            <QuoteCart active={path === "/cart"} />
            <div className="storefront-account-slot">
              {connected ? <ConnectedAccount /> : <LoginLink />}
            </div>
            <button className="storefront-menu-trigger" type="button" ref={trigger}
              aria-label="Open menu" aria-haspopup="dialog" aria-expanded={open}
              aria-controls={drawerId} onClick={() => {
                setDisclosure(null);
                dialog.current?.showModal();
                drawerClose.current?.focus();
                setDrawerPath(path);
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
            setDrawerPath(null);
            setDisclosure(null);
            trigger.current?.focus({ preventScroll: true });
          }}
          onClick={(event) => {
            if (event.target === event.currentTarget) close();
          }}
        >
          <div className="storefront-drawer-content">
            <div className="storefront-drawer-head">
              <h2 id={`${drawerId}-title`}>Menu</h2>
              <button ref={drawerClose} type="button" aria-label="Close menu" onClick={close}><Icon name="close" /></button>
            </div>
            {open && <nav aria-label="Mobile navigation"><Navigation path={path} info={info} close={close} /></nav>}
            <ThemeToggle className="storefront-drawer-theme" showLabel />
          </div>
        </dialog>
      </DisclosureContext.Provider>
    </header>
  );
}
