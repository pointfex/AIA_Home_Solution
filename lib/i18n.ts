export const locales = ["en", "bn"] as const;
export type Locale = (typeof locales)[number];
export type Localized = Record<Locale, string>;
export const isLocale = (value: string): value is Locale =>
  value === "en" || value === "bn";
export const text = (en: string): Localized => ({ en, bn: "" });
export function href(_locale: Locale, path = "") {
  return path ? `/${path.replace(/^\/+/, "")}` : "/";
}

const en = {
  home: "Home",
  products: "Products",
  services: "Services",
  projects: "Projects",
  about: "About",
  careers: "Careers",
  contact: "Contact",
  quotation: "Request a Quotation",
  login: "Login",
  skip: "Skip to main content",
  openMenu: "Open navigation",
  closeMenu: "Close navigation",
  mainNav: "Main navigation",
  footerNav: "Footer navigation",
  quickActions: "Quick actions",
  switchDark: "Switch to dark mode",
  switchLight: "Switch to light mode",
  whatsappChat: "Chat on WhatsApp (opens a new tab)",
  whatsappInfo: "WhatsApp contact information",
  whatsappPending:
    "Our WhatsApp number has not been published yet. You can prepare a project brief on the contact page.",
  allProducts: "View all products",
  allServiceCategories: "View all services",
  expandProducts: "Product categories",
  expandServices: "Service categories",
  expandCategory: "Expand category",
  collapseCategory: "Collapse category",
  selectedCategory: "Selected category",
  serviceCategories: "Filter services",
  noServices: "No services are published in this category yet.",
  reviewsTitle: "From our customers",
  rating: "Rating",
  intro: "Home & commercial solutions",
  heroTitle: "A better way",
  heroAccent: "to feel at home.",
  heroDescription:
    "Lighting, smart technology, security, and connected spaces. Thoughtfully planned for the way you live and work.",
  explore: "Explore our solutions",
  conceptVisual: "Concept visual",
  pause: "Pause lighting animation",
  resume: "Resume lighting animation",
  solutionsTitle: "Considered for your space.",
  solutionsDescription:
    "From a single room to a connected workplace. Find a starting point for your project.",
  featured: "Explore our products.",
  catalogIntro:
    "Browse selected Hikvision and Dahua camera models and solution concepts for homes and businesses.",
  catalogNotice:
    "Concepts are marked as illustrations. Camera model information is linked to the manufacturer. Confirm the exact model, lens, revision and availability with our team.",
  all: "All products",
  search: "Search products",
  searchServices: "Search services",
  searchPlaceholder: "Try Hikvision, Dahua, lighting, switches…",
  categories: "Product categories",
  noResults: "No matching products. Try another search or category.",
  clear: "Clear filters",
  results: "Results",
  viewDetails: "View details",
  inquire: "Discuss this solution",
  specifications: "Specifications",
  specificationPending:
    "Verified model, dimensions, materials, power, connectivity, compatibility, and warranty details have not yet been supplied.",
  gallery: "Image gallery",
  illustration: "Illustrative concept",
  scope: "Scope",
  availability: "Availability",
  confirmation: "Confirmed during consultation",
  backProducts: "Back to products",
  servicesTitle: "From the first idea to a considered plan.",
  servicesIntro:
    "Explore support for residential and commercial projects. Scope, site requirements, and availability are agreed before work begins.",
  serviceScope: "What we can discuss",
  consultation: "Discuss your requirements",
  allServices: "Explore all services",
  projectsTitle: "Spaces with possibility.",
  projectsIntro:
    "Our updated project showcase and interactive 3D previews are coming soon.",
  projectsPortfolioIntro:
    "Selected residential and commercial installations, scope, and deliverables.",
  projectNotice: "Our updated project showcase and interactive 3D previews are coming soon.",
  conceptProject: "Design concept",
  verifiedProjects: "Completed projects",
  projectsEmpty:
    "Verified project stories will appear here when approved images and details are available.",
  location: "Location",
  notAssigned: "Not assigned - concept only",
  related: "Related solution areas",
  backProjects: "Back to projects",
  aboutTitle: "One considered perspective. More possibilities.",
  aboutCopy:
    "AIA Home Solutions BD is a Bangladesh-based home and commercial solutions company. Our focus brings together lighting, smart technology, security, automation, entertainment, and digital setup.",
  aboutApproach:
    "We start with the space and the people who use it. Practical requirements, design preferences, and compatibility guide the conversation.",
  approach: "Our approach",
  approachItems: [
    "Understand your space",
    "Consider the right systems",
    "Agree a clear scope",
  ],
  careersTitle: "Build what comes next.",
  careersIntro:
    "Future opportunities across design, technology, operations, and customer support will be published here.",
  vacancies: "Current opportunities",
  noJobs: "No open positions are published at the moment.",
  noJobsDetail:
    "Check back for verified job descriptions and application details. We are not collecting applications yet.",
  role: "Role details",
  responsibilities: "Responsibilities",
  requirements: "Requirements",
  applicationUnavailable: "Applications are not open",
  jobPreview: "Job layout preview",
  jobPreviewNote:
    "This sample explains the future job layout. It is not a vacancy or an invitation to apply.",
  jobTemplate: "Future opportunities",
  jobTeam: "Team and location will be specified with each vacancy.",
  jobResponsibilities:
    "Approved responsibilities will be listed with the published role.",
  jobRequirements:
    "Experience and eligibility requirements will be provided with each vacancy.",
  contactTitle: "Tell us about your space.",
  contactIntro:
    "Planning a home, an office, or a commercial project? Prepare your requirements for a quotation conversation.",
  contactPending:
    "Verified phone, email, WhatsApp, and address details will be published here once supplied.",
  contactRegion: "Serving residential and commercial needs in Bangladesh.",
  formTitle: "Your project requirements",
  name: "Your name",
  email: "Email address",
  phone: "Phone (optional)",
  projectType: "Project type",
  residential: "Residential",
  commercial: "Commercial",
  hospitality: "Hospitality",
  other: "Other",
  solution: "Solution area",
  choose: "Choose a solution",
  projectLocation: "Project location (optional)",
  message: "What do you have in mind?",
  messageHint:
    "Describe your space, requirements, and preferred timing (at least 10 characters).",
  formNotice:
    "Online quotation requests are not available yet. You can download a brief to keep; it will not be sent to us.",
  submitUnavailable: "Online requests unavailable",
  download: "Download project brief",
  privacy:
    "Your entries stay on this page until you download them. Nothing is sent or saved online.",
  downloadReady:
    "Brief download prepared. It has not been sent to AIA Home Solutions BD.",
  downloadFailed:
    "The download could not be created. Please copy your notes instead.",
  validation:
    "Please complete the required fields and describe your project in at least 10 characters.",
  notProvided: "Not provided",
  loginTitle: "Welcome to your account.",
  authNotice: "Sign-in is not available yet.",
  authDescription:
    "Secure sign-in for customers and staff is coming soon. Please do not enter real credentials.",
  username: "Username",
  password: "Password", // fes:allow-secret UI field label
  showPassword: "Show password",
  hidePassword: "Hide password",
  signInUnavailable: "Sign-in unavailable",
  backHome: "Back to home",
  authFootnote:
    "This preview does not authenticate users or provide access to an account.",
  footerCopy:
    "Lighting, technology, and thoughtful solutions for homes and businesses in Bangladesh.",
  rights: "All rights reserved.",
  footerContact: "Plan your next space.",
  notFoundTitle: "This page is not here.",
  notFoundCopy: "Explore our solutions or return to the homepage.",
  errorTitle: "We couldn’t load this page.",
  errorCopy: "Please try again or return to the homepage.",
  retry: "Try again",
  loading: "Loading your next view…",
};
export type Dictionary = { [K in keyof typeof en]: (typeof en)[K] };
export const dictionaries: Record<Locale, Dictionary> = { en, bn: en };
