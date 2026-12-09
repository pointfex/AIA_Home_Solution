import type {RoleKind} from "./access";

export const accountStatuses=["active","suspended","deactivated"] as const;
export type AccountStatus=(typeof accountStatuses)[number];
export const directoryViews=["team","all","customers","disabled"] as const;
export type DirectoryView=(typeof directoryViews)[number];
export function resolveDirectoryView(view:DirectoryView|undefined,team=false):DirectoryView{
  return view??(team?"team":"all");
}
export function matchesDirectoryView(
  user:{role:RoleKind;disabledAt:unknown},
  view:DirectoryView,
):boolean{
  if(view==="team")return user.role!=="CUSTOMER";
  if(view==="customers")return user.role==="CUSTOMER";
  if(view==="disabled")return Boolean(user.disabledAt);
  return true;
}
export const accountStatusLabels:Record<AccountStatus,string>={
  active:"Active",suspended:"Suspended",deactivated:"Deactivated",
};
export function accountStatus(user:{disabledAt:unknown;suspendedAt:unknown}):AccountStatus{
  return user.suspendedAt?"suspended":user.disabledAt?"deactivated":"active";
}
export type AccountAvatar={displayName:string;image:string|null};
export type DirectoryUser = AccountAvatar & {
  id: string;
  email: string | null;
  phone: string | null;
  role: RoleKind;
  status: AccountStatus;
  isProtectedRoot: boolean;
  mfaEnabled: boolean;
};
export type PageInfo = {page: number; total: number; pageCount: number};
export type UserDirectory = PageInfo & {
  rows: DirectoryUser[];
  summary: {total: number; protectedRoots: number; admins: number; activeStaff: number; suspended: number};
};
export type ActivityPage = PageInfo & {
  rows: {
    id: string;
    date: string;
    performedBy: AccountAvatar;
    targetUser: AccountAvatar|null;
    role: RoleKind | null;
    action: string;
    details: string;
    status: "Completed" | "Unsuccessful" | "Recorded";
  }[];
};
