import "server-only";
import {Prisma} from "@prisma/client";
import {z} from "zod";
import {prisma} from "@/lib/prisma";
import {primaryRole,roleKinds,type RoleKind} from "@/lib/business/access";
import {internalEmailSuffix,normalizePhone} from "@/lib/business/auth-identity.mjs";
import {accountStatus,accountStatuses,directoryViews,resolveDirectoryView} from "@/lib/business/administration";
import {accountAvatarUrl} from "@/lib/business/administration-avatar";
import {describeActivity} from "@/lib/business/administration-activity";

const pageSize=20;
const pageInput=z.coerce.number().int().min(1).max(10_000).default(1);
const directoryInput=z.object({
  page:pageInput,
  q:z.string().trim().max(120).default(""),
  role:z.enum(roleKinds).optional(),
  status:z.enum([...accountStatuses,"inactive"]).optional(),
  view:z.enum(directoryViews).optional(),
}).strict();
const teamKinds:RoleKind[]=["SUPER_ADMIN","ADMIN","STAFF"];
const roleSelect={roles:{select:{role:{select:{kind:true}}}}} satisfies Prisma.UserSelect;
type AssignedRoles=Prisma.UserGetPayload<{select:typeof roleSelect}>;

function accountRole({roles}:AssignedRoles){
  return primaryRole(roles.map(({role})=>role.kind));
}

function forRole(kind:RoleKind):Prisma.UserWhereInput {
  const higher=roleKinds.slice(0,roleKinds.indexOf(kind));
  return {roles:{
    ...(kind==="CUSTOMER"?{}:{some:{role:{kind}}}),
    ...(higher.length?{none:{role:{kind:{in:higher}}}}:{}),
  }};
}

export async function listDirectory(params:URLSearchParams,team:boolean) {
  const {page,q,role,status,view}=directoryInput.parse(Object.fromEntries(params));
  const activeView=resolveDirectoryView(view,team);
  const compactPhone=q.replace(/[^+\d]/g,"");
  const phone=normalizePhone(q)??(compactPhone.startsWith("00")?`+${compactPhone.slice(2)}`:compactPhone);
  const where:Prisma.UserWhereInput={AND:[
    ...(activeView==="team"?[{roles:{some:{role:{kind:{in:teamKinds}}}}}]:[]),
    ...(activeView==="customers"?[forRole("CUSTOMER")]:[]),
    ...(activeView==="disabled"?[{disabledAt:{not:null}}]:[]),
    ...(role?[forRole(role)]:[]),
    ...(status==="active"?[{disabledAt:null}]:
      status==="suspended"?[{suspendedAt:{not:null}}]:
      status==="deactivated"?[{disabledAt:{not:null},suspendedAt:null}]:
      status==="inactive"?[{disabledAt:{not:null}}]:[]),
    ...(q?[{OR:[
      {displayName:{contains:q,mode:"insensitive" as const}},
      {email:{contains:q,mode:"insensitive" as const,not:{endsWith:internalEmailSuffix}}},
      ...(phone&&/^[+\d(). -]+$/.test(q)?[{phone:{contains:phone}}]:[]),
    ]}]:[]),
  ]};
  const [rows,total,totalUsers,protectedRoots,admins,activeStaff,suspended]=await prisma.$transaction([
    prisma.user.findMany({where,orderBy:[{displayName:"asc"},{id:"asc"}],skip:(page-1)*pageSize,take:pageSize,
      select:{...roleSelect,id:true,email:true,phone:true,displayName:true,image:true,disabledAt:true,suspendedAt:true,isProtectedRoot:true,twoFactorEnabled:true,
        twoFactors:{where:{verified:true},select:{id:true},take:1}},
    }),
    prisma.user.count({where}),
    prisma.user.count(),
    prisma.user.count({where:{...forRole("SUPER_ADMIN"),isProtectedRoot:true}}),
    prisma.user.count({where:forRole("ADMIN")}),
    prisma.user.count({where:{...forRole("STAFF"),disabledAt:null}}),
    prisma.user.count({where:{suspendedAt:{not:null}}}),
  ],{isolationLevel:Prisma.TransactionIsolationLevel.RepeatableRead});
  return {
    page,total,pageCount:Math.max(1,Math.ceil(total/pageSize)),
    summary:{total:totalUsers,protectedRoots,admins,activeStaff,suspended},
    rows:rows.map(({roles,twoFactors,twoFactorEnabled,email,image,disabledAt,suspendedAt,...user})=>({...user,
      status:accountStatus({disabledAt,suspendedAt}),image:accountAvatarUrl(image),
      role:accountRole({roles}),email:email.endsWith(internalEmailSuffix)?null:email,
      mfaEnabled:twoFactorEnabled&&twoFactors.length>0,
    })),
  };
}

export async function activityHistory(params:URLSearchParams) {
  const {page}=z.object({page:pageInput}).strict().parse(Object.fromEntries(params));
  const [rows,total]=await prisma.$transaction([
    prisma.auditLog.findMany({orderBy:[{createdAt:"desc"},{id:"desc"}],skip:(page-1)*pageSize,take:pageSize,
      select:{id:true,createdAt:true,action:true,entityId:true,entityType:true,metadata:true,
        actor:{select:{displayName:true,image:true,...roleSelect}}},
    }),
    prisma.auditLog.count(),
  ],{isolationLevel:Prisma.TransactionIsolationLevel.RepeatableRead});
  const userIds=rows.filter(row=>row.entityType==="User").map(row=>row.entityId);
  const pdfVersions=rows.flatMap(row=>{
    const metadata=row.metadata;
    return row.action==="document.archive"&&metadata&&typeof metadata==="object"&&!Array.isArray(metadata)&&
      metadata.resource==="documents"&&typeof metadata.version==="string"?[metadata.version]:[];
  });
  const [targets,documents]=await Promise.all([
    userIds.length?prisma.user.findMany({where:{id:{in:userIds}},select:{id:true,displayName:true,image:true}}):Promise.resolve([]),
    pdfVersions.length?prisma.documentVersion.findMany({where:{id:{in:pdfVersions}},select:{id:true,document:{select:{kind:true,reference:true}}}}):Promise.resolve([]),
  ]);
  const users=new Map(targets.map(({id,displayName,image})=>[id,{displayName,image:accountAvatarUrl(image)}]));
  const versions=new Map(documents.map(({id,document})=>[id,document]));
  return {page,total,pageCount:Math.max(1,Math.ceil(total/pageSize)),rows:rows.map(row=>{
    const metadata=row.metadata;
    const version=metadata&&typeof metadata==="object"&&!Array.isArray(metadata)&&typeof metadata.version==="string"
      ?versions.get(metadata.version):undefined;
    const targetUser=row.entityType==="User"?users.get(row.entityId)??null:null;
    return {
      id:row.id,date:row.createdAt,targetUser,
      performedBy:{
        displayName:row.actor?.displayName??(row.action.startsWith("auth.")?"Account not identified":"System"),
        image:accountAvatarUrl(row.actor?.image),
      },
      role:row.actor?accountRole(row.actor):null,
      ...describeActivity(row,targetUser?.displayName,version),
    };
  })};
}
