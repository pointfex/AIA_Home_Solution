"use client";
import {usePublished} from "./published-provider";

import { type Locale } from "@/lib/i18n";
import { requestCopy } from "@/lib/request-copy";
import { whatsappUrl } from "@/lib/whatsapp";
import { officeMapLinks, phoneHref, storefrontOffice } from "@/lib/storefront-content";
import { Icon, type IconName } from "@/components/ui/icon";
export function ContactDetails({ locale, showMap = false }: { locale: Locale; showMap?: boolean }) {
  const site=usePublished();
  const office=storefrontOffice(site,locale);
  const whatsapp=whatsappUrl(office.whatsapp,site.company.contact.whatsappMessage[locale]);
  const tel=phoneHref(office.phone);
  const {directions,embed,hasLocation}=officeMapLinks(office);
  const bn=locale==="bn";
  return <div className={showMap ? "business-contact-stack" : undefined}>
    <address className="business-contact">
      {tel && (
        <a className="contact-channel-link" href={tel}>
          <Icon name="phone" />
          <span>
            <small>{bn ? "ফোন" : "Phone"}</small>
            <strong>{office.phone}</strong>
          </span>
        </a>
      )}
      {whatsapp && (
        <a className="contact-channel-link" href={whatsapp} target="_blank" rel="noopener noreferrer">
          <Icon name="whatsapp" />
          <span>
            <small>WhatsApp</small>
            <strong>{office.whatsapp || (bn ? "সরাসরি চ্যাট করুন" : "Chat on WhatsApp")}</strong>
          </span>
        </a>
      )}
      {office.email && (
        <a className="contact-channel-link" href={`mailto:${office.email}`}>
          <Icon name="mail" />
          <span>
            <small>{bn ? "ইমেইল" : "Email"}</small>
            <strong>{office.email}</strong>
          </span>
        </a>
      )}
      {office.address && (
        <div className="contact-address-block">
          <Icon name="pin" />
          <div>
            <small>{bn ? "অফিসের ঠিকানা" : "Office address"}</small>
            <p>{office.address}</p>
          </div>
        </div>
      )}
      {hasLocation && !showMap && (
        <a className="contact-map-link" href={directions} target="_blank" rel="noopener noreferrer">
          <span>{bn ? "গুগল ম্যাপে দেখুন" : "Open in Google Maps"}</span>
          <Icon name="diagonal" />
        </a>
      )}
    </address>
    {showMap && hasLocation && (
      <div className="contact-map-card">
        <iframe
          className="contact-map-frame"
          src={embed}
          title={bn ? "গুগল ম্যাপ — এআইএ অফিস" : "Google Maps — AIA office"}
          loading="lazy"
          referrerPolicy="no-referrer-when-downgrade"
        />
        <a className="contact-map-link" href={directions} target="_blank" rel="noopener noreferrer">
          <span>{bn ? "গুগল ম্যাপে দিকনির্দেশনা দেখুন" : "Open directions in Google Maps"}</span>
          <Icon name="diagonal" />
        </a>
      </div>
    )}
  </div>;
}
function safeSocialUrl(value: string | null, network: string) {
  if (!value) return null;
  try {
    const url = new URL(value);
    const hosts: Record<string, string[]> = {
      facebook: ["facebook.com", "fb.com"], instagram: ["instagram.com"],
      youtube: ["youtube.com", "youtu.be"], linkedin: ["linkedin.com"],
    };
    if (url.protocol !== "https:" || url.username || url.password ||
      !hosts[network]?.some((host) => url.hostname === host || url.hostname.endsWith("." + host))) return null;
    return url.href;
  } catch { return null; }
}
export function SocialLinks({ locale }: { locale: Locale }) {
  const site=usePublished();
  const {company}=site;
  const settings = company.socialLinks;
  const profiles: { label: string; icon: IconName; url: string | null }[] = [
    { label: "Facebook", icon: "facebook" as const, url: settings.facebookUrl },
    { label: "Instagram", icon: "instagram" as const, url: settings.instagramUrl },
    { label: "YouTube", icon: "youtube" as const, url: settings.youtubeUrl },
    { label: "LinkedIn", icon: "linkedin" as const, url: settings.linkedinUrl },
  ].map((item) => ({ ...item, url: safeSocialUrl(item.url || company.social.find((s) => s.network === item.icon)?.url || null, item.icon) }));
  profiles.push({ label: "WhatsApp", icon: "whatsapp", url: whatsappUrl(storefrontOffice(site,locale).whatsapp, company.contact.whatsappMessage[locale]) });
  const unavailable = locale === "bn" ? "লিংক এখনো যুক্ত হয়নি" : "Link not configured yet";
  return <div className="social-links">
    <p>{requestCopy(locale).socials}</p>
    <ul>{profiles.map((item) => <li key={item.label}>
      {item.url ? <a className="social-icon" href={item.url} target="_blank" rel="noopener noreferrer"
        aria-label={`${item.label} (${locale === "bn" ? "নতুন ট্যাব" : "new tab"})`} title={item.label}>
        <Icon name={item.icon} />
      </a> : <span className="social-icon social-unavailable" role="link" aria-disabled="true"
        aria-label={`${item.label}: ${unavailable}`} title={`${item.label}: ${unavailable}`}>
        <Icon name={item.icon} />
      </span>}
    </li>)}</ul>
    {profiles.some((item) => !item.url) && <small>{locale === "bn" ? "কিছু সামাজিক লিংক শীঘ্রই যুক্ত হবে।" : "More social links coming soon."}</small>}
  </div>;
}
