import { text, type Localized } from "./i18n";
import { type BrandingSettings } from "./branding";
import { companySettings } from "./business/company-settings";

export type PublishStatus = "draft" | "published";
export type Media = {
  src: string;
  alt: Localized;
  kind: "concept" | "verified";
};
// Stable content IDs stay open to CMS-created categories and child categories.
export type CategoryId = string;
export type SolutionCategory = {
  id: CategoryId;
  name: Localized;
  description: Localized;
  image?: string;
  visualIcon?: string;
  children?: SolutionCategory[];
};
export type ProductConcept = {
  slug: string;
  category: CategoryId;
  name: Localized;
  description: Localized;
  illustration:
    | "linear"
    | "halo"
    | "lock"
    | "switch"
    | "sensor"
    | "camera"
    | "speaker"
    | "outdoor"
    | "network";
  images: Media[];
  specifications: { label: Localized; value: Localized }[];
  status: PublishStatus;
  contentKind: "concept" | "verified-product";
  brand?: string;
  cameraType?: string;
  manufacturerUrl?: string;
  collections?: ("featured" | "new-arrivals" | "new-designs" | "hikvision")[];
  availabilityStatus?: "in-stock" | "pre-order" | "out-of-stock";
  availableStock?: number;
  priceVisibility?: "inherit" | "show" | "hide";
  publicPrice?: { amount: string; currency: string };
};
export type Service = {
  slug: string;
  name: Localized;
  description: Localized;
  scope: Localized[];
  areas: CategoryId[];
  image: Media;
  status: PublishStatus;
};
export type PortfolioProject = {
  slug: string;
  name: Localized;
  category: Localized;
  location: Localized | null;
  client?: Localized;
  scope?: Localized[];
  deliverables?: Localized[];
  cover: Media;
  gallery: Media[];
  description: Localized;
  areas: CategoryId[];
  status: PublishStatus;
  contentKind: "concept" | "completed-project";
};
export type Job = {
  slug: string;
  title: Localized;
  team: Localized;
  location: Localized;
  description: Localized;
  responsibilities: Localized[];
  requirements: Localized[];
  status: PublishStatus;
  applicationsOpen: boolean;
  startDate?: string;
  closingDate?: string;
};

// Public allowlist only. Never put acquisition costs, selling prices, credentials,
// customer records, or internal product fields in this module or client props.
export type SiteSettings = {
  name: string;
  country: Localized;
  contact: {
    phone: string | null;
    email: string | null;
    whatsapp: string | null;
    whatsappMessage: Localized;
    address: Localized | null;
  };
  socialLinks: { facebookUrl: string | null; instagramUrl: string | null; youtubeUrl: string | null; linkedinUrl: string | null };
  social: {
    network: "facebook" | "linkedin" | "instagram" | "youtube" | "other";
    label: string;
    url: string;
  }[];
  logos: BrandingSettings;
};
export const company: SiteSettings = companySettings;
export {navigationKeys as navigation} from './navigation';
export const media = {
  hero: {
    src: "/images/lighting-hero.webp",
    alt: text(
      "Conceptual suspended lighting installation in a charcoal architectural space",
    ),
    kind: "concept",
  },
  home: {
    src: "/images/residential-concept.webp",
    alt: text(
      "Residential design concept with warm lighting and natural materials",
    ),
    kind: "concept",
  },
  commercial: {
    src: "/images/hospitality-concept.webp",
    alt: text(
      "Hospitality design concept with pendant lighting over a stone counter",
    ),
    kind: "concept",
  },
} satisfies Record<string, Media>;

export const categories: SolutionCategory[] = [
  {
    id: "lighting",
    name: text("Lighting"),
    description: text(
      "Architectural and decorative light for everyday spaces.",
    ),
  },
  {
    id: "automation",
    name: text("Smart home automation"),
    description: text(
      "Consider connected control around your routines.",
    ),
  },
  {
    id: "access",
    name: text("Smart door locks"),
    description: text(
      "Explore access options suited to your doors.",
    ),
  },
  {
    id: "switches",
    name: text("Switches & sockets"),
    description: text(
      "Plan convenient controls and power points.",
    ),
  },
  {
    id: "sensors",
    name: text("Sensors & control"),
    description: text(
      "Discuss sensing and control requirements.",
    ),
  },
  {
    id: "security",
    name: text("CCTV & security"),
    description: text(
      "A considered view of surveillance and coverage.",
    ),
  },
  {
    id: "audio",
    name: text("Audio & entertainment"),
    description: text(
      "Explore wireless audio and entertainment setups.",
    ),
  },
  {
    id: "outdoor",
    name: text("Outdoor & maintenance"),
    description: text(
      "Plan outdoor systems and ongoing care.",
    ),
  },
  {
    id: "digital",
    name: text("Digital & commercial"),
    description: text(
      "Connected infrastructure for home and work.",
    ),
  },
];

// Category previews are independent of product inventory and product imagery.
export const solutionPreviews = [
  { id: "lighting", icon: "spark", name: text("Lighting Solutions"), description: text("Architectural and decorative light for your space.") },
  { id: "automation", icon: "layers", name: text("Smart Home Automation"), description: text("Connected comfort, shaped around everyday routines.") },
  { id: "access", icon: "lock", name: text("Smart Door Locks"), description: text("Thoughtful access for homes and workplaces.") },
  { id: "switches", icon: "controls", name: text("Switches & Sockets"), description: text("Refined controls and practical power points.") },
  { id: "security", icon: "camera", name: text("CCTV & Security"), description: text("Plan visibility, coverage, and peace of mind.") },
  { id: "audio-digital", icon: "audio", name: text("Audio & Digital Solutions"), description: text("Sound, connectivity, and digital essentials.") },
] as const;
