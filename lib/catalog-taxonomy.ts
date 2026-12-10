import type { Locale } from "./i18n";
import type { SolutionCategory } from "./public-content";

type Subcategory = {
  id: string;
  name: string;
  description?: string;
};

type ProductDomain = {
  id: string;
  name: string;
  nameBn: string;
  children: readonly Subcategory[];
};

export const catalogTaxonomy = [
  {
    id: "lighting", name: "Lighting", nameBn: "আলোকসজ্জা",
    children: [
      { id: "architectural-recessed", name: "Architectural & Recessed", description: "Down Light, Spot Light, Track Light, Magnetic Track Light, Wall Washer, LED Profile Light, LED Panel Light" },
      { id: "decorative-ambient", name: "Decorative & Ambient", description: "Chandelier Light, Exclusive Chandelier Light, Pendant Light, Table Lamp, Floor Lamp, LED Strip Light" },
      { id: "general-utility", name: "General & Utility", description: "LED Bulb, Tube Light, Stair Light" },
      { id: "outdoor-commercial-industrial", name: "Outdoor, Commercial & Industrial", description: "Garden Light, Floor Spot Light, Underwater Light, LED Flood Light, Street Lamp, Industrial Ceiling Light, Auditorium Light, Explosion Proof Light, Customized Light" },
    ],
  },
  {
    id: "automation", name: "Smart Home Automation", nameBn: "স্মার্ট হোম অটোমেশন",
    children: [
      { id: "smart-home-gateways-bridges", name: "Smart Home Gateways & Bridges (Zigbee / Matter / Wi-Fi)" },
      { id: "wall-mounted-touch-control-panels", name: "Wall-Mounted Touch Control Panels" },
      { id: "motorized-curtain-tracks-motors", name: "Motorized Curtain Tracks & Motors" },
      { id: "smart-roller-blind-controllers", name: "Smart Roller & Blind Controllers" },
      { id: "smart-ir-blasters", name: "Smart IR Blasters (AC / TV Controllers)" },
      { id: "smart-thermostats-relay-modules", name: "Smart Thermostats & Relay Modules" },
    ],
  },
  {
    id: "access", name: "Smart Door Locks & Access Control", nameBn: "স্মার্ট দরজার লক ও প্রবেশ নিয়ন্ত্রণ",
    children: [
      { id: "biometric-fingerprint-face-recognition-locks", name: "Biometric Fingerprint & Face-Recognition Locks" },
      { id: "keypad-pin-rfid-card-door-locks", name: "Keypad / PIN & RFID Card Door Locks" },
      { id: "smart-rim-mortise-locks", name: "Smart Rim & Mortise Locks" },
      { id: "glass-door-smart-locks", name: "Glass Door Smart Locks" },
      { id: "video-doorbells-smart-intercoms", name: "Video Doorbells & Smart Intercoms" },
      { id: "magnetic-locks-attendance-terminals", name: "Magnetic Locks & Attendance Terminals" },
    ],
  },
  {
    id: "switches", name: "Switches & Sockets", nameBn: "সুইচ ও সকেট",
    children: [
      { id: "touch-glass-switches", name: "Wi-Fi / Zigbee Touch Glass Switches (1–4 Gang)" },
      { id: "smart-dimmer-fan-speed-switches", name: "Smart Dimmer & Fan Speed Switches" },
      { id: "scene-wireless-remote-switches", name: "Scene & Wireless Remote Switches" },
      { id: "modular-wall-switches", name: "Modular Wall Switches" },
      { id: "universal-usb-c-wall-power-sockets", name: "Universal & USB-C Wall Power Sockets" },
      { id: "floor-pop-up-weatherproof-sockets", name: "Floor Pop-Up & Weatherproof Sockets" },
    ],
  },
  {
    id: "sensors", name: "Sensors & Control", nameBn: "সেন্সর ও নিয়ন্ত্রণ",
    children: [
      { id: "pir-motion-sensors", name: "PIR Motion Sensors" },
      { id: "mmwave-human-presence-sensors", name: "mmWave Human Presence Sensors" },
      { id: "door-window-contact-sensors", name: "Door / Window Contact Sensors" },
      { id: "smoke-gas-water-leak-detectors", name: "Smoke, Gas & Water Leak Detectors" },
      { id: "temperature-humidity-sensors", name: "Temperature & Humidity Sensors" },
    ],
  },
  {
    id: "security", name: "CCTV Cameras & Security", nameBn: "সিসিটিভি ক্যামেরা ও নিরাপত্তা",
    children: [
      { id: "dome-turret-ip-cameras", name: "Dome & Turret IP Cameras" },
      { id: "bullet-outdoor-cameras", name: "Bullet Outdoor Cameras" },
      { id: "ptz-cameras", name: "PTZ (Pan-Tilt-Zoom) Cameras" },
      { id: "wi-fi-solar-smart-cameras", name: "Wi-Fi / Solar Smart Cameras" },
      { id: "nvr-dvr-recorders", name: "NVR & DVR Recorders" },
      { id: "poe-switches-power-supplies", name: "PoE Switches & Power Supplies" },
      { id: "surveillance-hdds-cables-connectors", name: "Surveillance HDDs, Cables & Connectors" },
    ],
  },
  {
    id: "audio", name: "Audio & Digital", nameBn: "অডিও ও ডিজিটাল",
    children: [
      { id: "ceiling-wall-architectural-speakers", name: "Ceiling & Wall Architectural Speakers" },
      { id: "multi-zone-smart-amplifiers", name: "Multi-Zone Smart Amplifiers" },
      { id: "home-theater-sound-systems", name: "Home Theater & Sound Systems" },
      { id: "conference-room-av-digital-displays", name: "Conference Room AV & Digital Displays" },
      { id: "digital-signage-commercial-setup-gear", name: "Digital Signage & Commercial Setup Gear" },
    ],
  },
  {
    id: "outdoor", name: "Outdoor & Maintenance", nameBn: "বহিরাঙ্গন ও রক্ষণাবেক্ষণ",
    children: [
      { id: "solar-garden-perimeter-fixtures", name: "Solar Garden & Perimeter Fixtures" },
      { id: "weatherproof-enclosures-surge-protectors", name: "Weatherproof Enclosures & Surge Protectors" },
      { id: "led-drivers-power-adapters", name: "LED Drivers & Power Adapters" },
      { id: "replacement-modules-installation-accessories", name: "Replacement Modules & Installation Accessories" },
    ],
  },
] as const satisfies readonly ProductDomain[];

export type CatalogDomainId = (typeof catalogTaxonomy)[number]["id"];

function filteredProducts(id: string) {
  return `/en/products?${new URLSearchParams({ category: id })}`;
}

export function publishedCatalogDomains(categories: SolutionCategory[], locale: Locale = "en") {
  const taxonomyById = new Map<string, ProductDomain>(catalogTaxonomy.map((domain) => [domain.id, domain]));

  return categories
    .filter((category) => category.id !== "spaces")
    .map((root) => {
      const canonical = taxonomyById.get(root.id);
      const canonicalChildren = new Map<string, Subcategory>(
        (canonical?.children ?? []).map((child) => [child.id, child]),
      );

      const children = (root.children ?? []).map((child) => {
        const fallbackChild = canonicalChildren.get(child.id);
        const childName =
          child.name[locale]?.trim() ||
          child.name.en.trim() ||
          (locale === "bn" ? fallbackChild?.name : undefined) ||
          fallbackChild?.name ||
          child.id;
        const childDesc =
          child.description[locale]?.trim() ||
          child.description.en.trim() ||
          fallbackChild?.description ||
          undefined;
        return {
          id: child.id,
          name: childName,
          description: childDesc,
          href: filteredProducts(child.id),
        };
      });

      const rootName =
        root.name[locale]?.trim() ||
        root.name.en.trim() ||
        (locale === "bn" ? canonical?.nameBn : canonical?.name) ||
        canonical?.name ||
        root.id;

      return {
        id: root.id,
        name: rootName,
        href: filteredProducts(root.id),
        children,
      };
    });
}
