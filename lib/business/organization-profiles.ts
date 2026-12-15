export const organizationProfileTypes = ["client", "partner"] as const;
export type OrganizationProfileType = (typeof organizationProfileTypes)[number];

export function organizationProfileType(slug: string, explicitType?: OrganizationProfileType): OrganizationProfileType | null {
  return explicitType || (slug.startsWith("partner-") ? "client" : null);
}
