import type {QuotationDraft} from "./documents.ts";

export const REQUEST_STATUSES = [
  "PENDING_REVIEW",
  "IN_REVIEW",
  "AWAITING_CUSTOMER",
  "SCHEDULED",
  "COMPLETED",
  "CANCELLED",
] as const;
export type RequestStatusValue = (typeof REQUEST_STATUSES)[number];
export type RequestStatusFilter = "" | "ACTIVE" | RequestStatusValue;
export type RequestSortMode = "status" | "recent" | "updated" | "oldest";

export function requestStatusFilter(statusParam: string, activeParam = "") {
  if (activeParam === "true" || statusParam === "ACTIVE") return { notIn: ["COMPLETED", "CANCELLED"] as RequestStatusValue[] };
  if (!statusParam) return undefined;
  if ((REQUEST_STATUSES as readonly string[]).includes(statusParam)) {
    return statusParam as RequestStatusValue;
  }
  throw new RangeError("INVALID_STATUS_FILTER");
}

export function requestOrderBy(sortParam = "status") {
  if (!sortParam || sortParam === "status") {
    return [{ status: "asc" as const }, { createdAt: "desc" as const }, { id: "asc" as const }];
  }
  if (sortParam === "recent") {
    return [{ createdAt: "desc" as const }, { id: "asc" as const }];
  }
  if (sortParam === "updated") {
    return [{ updatedAt: "desc" as const }, { id: "asc" as const }];
  }
  if (sortParam === "oldest") {
    return [{ createdAt: "asc" as const }, { id: "asc" as const }];
  }
  throw new RangeError("INVALID_SORT_MODE");
}

// Request dates use Bangladesh calendar days, with an exclusive upper bound.
export function requestDateRange(from: string, to: string) {
  const date = (value: string) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || !Number.isFinite(Date.parse(value)) || new Date(value).toISOString().slice(0,10) !== value) throw new RangeError('INVALID_DATE_RANGE');
    return new Date(value+'T00:00:00+06:00');
  };
  const gte = from ? date(from) : undefined;
  const end = to ? date(to) : undefined;
  if (gte && end && gte > end) throw new RangeError('INVALID_DATE_RANGE');
  return { ...(gte ? {gte} : {}), ...(end ? {lt: new Date(end.getTime()+86400000)} : {}) };
}

export function parseRequestRequirements(raw: string) {
  const normalized = raw.replaceAll('\r\n','\n').trim();
  const match = normalized.match(/^(?:([\s\S]*?)\n)?Purpose: ([^\n]*)\nMeeting: ([^\n]*)\nTime: ([^\n]*)\nAlternative: ([^\n]*)\nServices: ?([^\n]*)$/);
  if (!match) return {message: normalized, preferences: [] as {label:string;value:string}[]};
  return {message: (match[1] || '').trim(), preferences: [
    {label:'Purpose',value:match[2]}, {label:'Contact preference',value:match[3]},
    ...(match[3] === 'contact' ? [] : [{label:'Time window',value:match[4]}, {label:'Alternative availability',value:match[5]}]),
  ].filter(row=>row.value)};
}

// Use the submitted contact snapshot even when a guest later changes their profile.
export function requestToQuotation(base:QuotationDraft,request:{
 reference:string;
 requirements:string;
 contactSnapshot:{name?:string;phone?:string;email?:string;address?:string};
 guest:{name:string;phone:string|null;email:string|null}|null;
 items:{id:string;quantity:string;descriptionSnapshot:{name?:{en:string;bn?:string}}}[];
},locale:'en'|'bn'):QuotationDraft {
 const contact=request.contactSnapshot;
 return {
  ...base,
  client:contact.name||request.guest?.name||'',
  attention:'',
  phone:contact.phone||request.guest?.phone||'',
  email:(contact.email||request.guest?.email||'').replace('[protected identity]',''),
  address:contact.address||'',
  notes:(request.reference+'\n'+request.requirements).slice(0,4000),
  items:request.items.length?request.items.map(item=>({
   id:item.id,code:'',description:item.descriptionSnapshot.name?.[locale]||item.descriptionSnapshot.name?.en||'Requested item',quantity:item.quantity,unit:'pcs',unitPrice:'0',
  })):[{id:request.reference,code:'',description:parseRequestRequirements(request.requirements).message.slice(0,200)||'Requested item',quantity:'1',unit:'pcs',unitPrice:'0'}],
 };
}
