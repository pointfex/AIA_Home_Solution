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

export const productConcepts: ProductConcept[] = [
  {
    slug: "architectural-lighting",
    collections: ["featured"],
    category: "lighting",
    name: text("Architectural lighting"),
    description: text(
      "Linear and ambient lighting concepts that work with the architecture.",
    ),
    illustration: "linear",
    images: [],
    specifications: [],
    status: "published",
    contentKind: "concept",
  },
  {
    slug: "decorative-lighting",
    category: "lighting",
    name: text("Decorative lighting"),
    description: text(
      "Explore pendant forms and a focal point for your room.",
    ),
    illustration: "halo",
    images: [],
    specifications: [],
    status: "published",
    contentKind: "concept",
  },
  {
    slug: "connected-home",
    category: "automation",
    name: text("Connected home control"),
    description: text(
      "Plan how lighting, controls, and daily routines could work together. Compatibility needs assessment.",
    ),
    illustration: "switch",
    images: [],
    specifications: [],
    status: "published",
    contentKind: "concept",
  },
  {
    slug: "smart-door-access",
    collections: ["featured"],
    category: "access",
    name: text("Smart door access"),
    description: text(
      "An access-control concept. Door suitability and access methods require confirmation.",
    ),
    illustration: "lock",
    images: [],
    specifications: [],
    status: "published",
    contentKind: "concept",
  },
  {
    slug: "smart-switches",
    category: "switches",
    name: text("Smart switches & sockets"),
    description: text(
      "Consider switch placement, finish, and circuit requirements with your project team.",
    ),
    illustration: "switch",
    images: [],
    specifications: [],
    status: "published",
    contentKind: "concept",
  },
  {
    slug: "sensors-and-controls",
    category: "sensors",
    name: text("Sensors & control systems"),
    description: text(
      "Explore sensing needs and possible control scenarios for your space.",
    ),
    illustration: "sensor",
    images: [],
    specifications: [],
    status: "published",
    contentKind: "concept",
  },
  {
    slug: "surveillance-planning",
    collections: ["featured"],
    category: "security",
    name: text("CCTV & surveillance"),
    description: text(
      "Explore camera placement, privacy, recording needs, and site coverage.",
    ),
    illustration: "camera",
    images: [],
    specifications: [],
    status: "published",
    contentKind: "concept",
  },
  {
    slug: "wireless-audio",
    category: "audio",
    name: text("Wireless audio"),
    description: text(
      "Discuss room layout, listening needs, and a suitable entertainment setup.",
    ),
    illustration: "speaker",
    images: [],
    specifications: [],
    status: "published",
    contentKind: "concept",
  },
  {
    slug: "outdoor-solutions",
    category: "outdoor",
    name: text("Outdoor solutions"),
    description: text(
      "Consider outdoor lighting, site conditions, and maintenance needs. Suitability must be verified.",
    ),
    illustration: "outdoor",
    images: [],
    specifications: [],
    status: "published",
    contentKind: "concept",
  },
  {
    slug: "digital-setup",
    category: "digital",
    name: text(
      "Home & commercial digital setup",
    ),
    description: text(
      "Plan connectivity, device placement, and practical digital requirements for your space.",
    ),
    illustration: "network",
    images: [],
    specifications: [],
    status: "published",
    contentKind: "concept",
  },
];

export const publicServices: Service[] = [
  {
    slug: "lighting-design",
    name: text("Lighting planning & design"),
    description: text(
      "Consider ambient, task, and accent light around the architecture and how the space is used.",
    ),
    scope: [
      text("Room use and lighting direction"),
      text(
        "Fixture placement and design coordination",
      ),
    ],
    areas: ["lighting", "outdoor"],
    image: media.home,
    status: "published",
  },
  {
    slug: "smart-systems",
    name: text("Smart systems consultation"),
    description: text(
      "Define automation, access, and control requirements before selecting compatible systems.",
    ),
    scope: [
      text(
        "Routine and control requirements",
      ),
      text(
        "Compatibility and installation review",
      ),
    ],
    areas: ["automation", "access", "switches", "sensors"],
    image: media.home,
    status: "published",
  },
  {
    slug: "security-planning",
    name: text(
      "Security & surveillance planning",
    ),
    description: text(
      "Discuss site coverage, access, privacy, and recording requirements for homes and businesses.",
    ),
    scope: [
      text(
        "Site and camera coverage review",
      ),
      text(
        "Privacy, access, and recording requirements",
      ),
    ],
    areas: ["security", "access"],
    image: media.commercial,
    status: "published",
  },
  {
    slug: "connected-spaces",
    name: text(
      "Audio, connectivity & digital setup",
    ),
    description: text(
      "Bring room layout, entertainment, and connectivity needs into a practical project brief.",
    ),
    scope: [
      text("Room and device layout"),
      text("Connectivity and system coordination"),
    ],
    areas: ["audio", "digital"],
    image: media.commercial,
    status: "published",
  },
  {
    slug: "project-support",
    name: text(
      "Project coordination & ongoing care",
    ),
    description: text(
      "Discuss product selection, installation coordination, outdoor needs, and a suitable maintenance scope.",
    ),
    scope: [
      text(
        "Selection and installation coordination",
      ),
      text(
        "Maintenance requirements and agreed support",
      ),
    ],
    areas: ["outdoor", "digital", "lighting"],
    image: media.hero,
    status: "published",
  },
];
export const portfolio: PortfolioProject[] = [
  {
    slug: "residential-concept",
    name: text("A considered home"),
    category: text("Residential concept"),
    location: null,
    cover: media.home,
    gallery: [media.home],
    description: text(
      "An original visual concept exploring warm light, natural materials, and a comfortable residential atmosphere. No installation or completed work is claimed.",
    ),
    areas: ["lighting", "automation", "audio"],
    status: "published",
    contentKind: "concept",
  },
  {
    slug: "commercial-concept",
    name: text("An inviting commercial space"),
    category: text("Hospitality concept"),
    location: null,
    cover: media.commercial,
    gallery: [media.commercial],
    description: text(
      "An original hospitality visual concept exploring atmosphere, material, and light. It illustrates a design direction, not an AIA client project.",
    ),
    areas: ["lighting", "security", "digital"],
    status: "published",
    contentKind: "concept",
  },
];
export const jobs: Job[] = [];
