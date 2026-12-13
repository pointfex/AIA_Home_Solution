import { text } from "../../lib/i18n";
import { media, type PortfolioProject, type ProductConcept, type Service } from "../../lib/public-content";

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
