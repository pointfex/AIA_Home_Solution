export const resources=["products","categories","services","projects","content","company","media","requests","customers","quotations","sales","payments","inventory","documents","reports","users","roles","audit","pricing","tasks","applications","email","returns"] as const;
export const actions=["view","create","update","archive","publish","approve","issue","export","manage"] as const;
export const allScopes=resources.flatMap(r=>actions.map(a=>`${r}.${a}`));
export const roleKinds=["SUPER_ADMIN","ADMIN","STAFF","CUSTOMER"] as const;
export type RoleKind=(typeof roleKinds)[number];
export const roleLabels:Record<RoleKind,string>={SUPER_ADMIN:"Super Admin",ADMIN:"Admin",STAFF:"Staff",CUSTOMER:"Customer"};
export const staffScopes=["requests.view","sales.view","email.view"];
export function primaryRole(kinds:RoleKind[]):RoleKind {
  return roleKinds.find(kind=>kinds.includes(kind))??"CUSTOMER";
}
export function requiresMfa(kind:RoleKind) {
  return kind==="SUPER_ADMIN"||kind==="ADMIN";
}
export function isAdminRole(kind:RoleKind|null|undefined):kind is "SUPER_ADMIN"|"ADMIN" {
  return kind==="SUPER_ADMIN"||kind==="ADMIN";
}
export function canManageUser(actor:RoleKind,target:RoleKind,next:RoleKind,protectedRoot=false) {
  if(protectedRoot||target==="SUPER_ADMIN"||next==="SUPER_ADMIN")return false;
  if(actor==="SUPER_ADMIN")return true;
  return actor==="ADMIN"&&(
    target==="CUSTOMER"&&next==="STAFF"||target==="STAFF"&&(next==="CUSTOMER"||next==="STAFF")
  );
}
export type AccessProfile={id:string;active:boolean;root:boolean;customerOnly:boolean;roles:string[];allowed:string[];denied:string[];kind?:RoleKind;mfaEnrolled?:boolean};
export function hasAccess(profile:AccessProfile|null,scope:string) {
  if(!profile?.active||profile.customerOnly||!allScopes.includes(scope))return false;
  if(profile.root)return true;
  if(profile.kind==="STAFF")return staffScopes.includes(scope);
  if(profile.kind==="ADMIN")return !scope.startsWith("roles.")&&!scope.startsWith("audit.");
  return !profile.denied.includes(scope)&&profile.allowed.includes(scope);
}
export function effectiveScopes(roleScopes:string[],overrides:{scope:string;effect:"ALLOW"|"DENY"}[]) {
  const denied=overrides.filter(o=>o.effect==="DENY").map(o=>o.scope);
  return {denied,allowed:[...new Set([...roleScopes,...overrides.filter(o=>o.effect==="ALLOW").map(o=>o.scope)])].filter(s=>allScopes.includes(s)&&!denied.includes(s))};
}
