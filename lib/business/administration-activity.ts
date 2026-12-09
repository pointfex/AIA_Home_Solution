import {roleKinds,roleLabels,type RoleKind} from "@/lib/business/access";
import type {ActivityPage} from "@/lib/business/administration";

const actions:Record<string,string>={
  "application.submit":"Received job application","application.review":"Reviewed job application",
  "application.resume.upload":"Received applicant résumé",
  "auth.sign-in.email":"Signed in with a password","auth.sign-out":"Signed out",
  "auth.change-password":"Changed password","auth.two-factor.enable":"Started two-step verification setup",
  "auth.two-factor.generate-backup-codes":"Replaced recovery codes",
  "auth.mfa.verified":"Verified two-step sign-in","auth.sensitive.reauthenticated":"Confirmed identity for account changes",
  "auth.mfa.rotation.prepared":"Prepared a new authenticator","auth.mfa.rotation.completed":"Replaced authenticator",
  "auth.mfa.rotation.cancelled":"Cancelled authenticator replacement",
  "admin.profile.update":"Updated admin profile",
  "category.save":"Saved product category","category.archive":"Archived product category",
  "company.draft.save":"Saved company profile draft","company.publish":"Published company profile",
  "company.document_settings.save":"Updated document defaults",
  "content.draft.save":"Saved website draft","content.publish":"Published website content","content.unpublish":"Unpublished website content",
  "credit_note.issue":"Issued credit note",
  "customer.create":"Added customer","customer.update":"Updated customer","customer.archive":"Archived customer",
  "customer.followup":"Scheduled customer follow-up",
  "document.archive":"Generated document PDF","document.draft.save":"Saved document draft",
  "document.from.sale":"Prepared document from sale","document.submit":"Submitted document for approval",
  "document.approve":"Approved document","document.issue":"Issued document",
  "email.draft":"Prepared email","email.review":"Approved email for sending","email.queue":"Scheduled email for sending",
  "email.queue.cancel":"Cancelled scheduled email","email.template.revise":"Updated email template",
  "inventory.reorder_point.update":"Changed stock reorder level","stock.adjust":"Adjusted stock level",
  "media.upload":"Added a media file",
  "payment.record":"Recorded payment","payment_method.save":"Updated payment method",
  "product.create":"Added product","product.update":"Updated product details","product.publish":"Published product",
  "product.unpublish":"Unpublished product","product.draft":"Unpublished product","product.published":"Published product",
  "product.archive":"Archived product","product.archived":"Archived product",
  "product.price_visibility.update":"Updated product price visibility",
  "quotation.draft.save":"Saved quotation draft","quotation.submit":"Submitted quotation for approval",
  "quotation.approve":"Approved quotation","quotation.issue":"Issued quotation",
  "quotation.manual_dispatch.record":"Recorded quotation delivery","quotation.portal.grant":"Shared quotation with customer",
  "quotation.portal.revoke":"Removed customer access to quotation",
  "receipt.draft.create":"Prepared receipt","refund.record":"Recorded refund",
  "request.created":"Received customer request","request.note.add":"Added request note","request.status.update":"Updated request status",
  "request.visit.save":"Scheduled customer visit",
  "return.draft":"Prepared sale return","return.approve":"Approved sale return","return.post":"Recorded sale return",
  "return.cancel":"Cancelled sale return","review.verify":"Verified customer review",
  "root.onboarding.prepared":"Prepared Super Admin invitation",
  "sale.commit":"Recorded sale","sale.delivery.record":"Recorded delivery",
  "service.draft.save":"Saved service draft","service.publish":"Published service","service.unpublish":"Unpublished service",
  "service.archive":"Archived service",
  "staff.invite.create":"Invited a team member","staff.onboarding.complete":"Activated team account",
  "task.create":"Created task","task.update":"Updated task","task.archive":"Archived task","role.save":"Updated a role",
};

const resources:Record<string,string>={
  Authentication:"Account security",Session:"Account security",User:"User account",Role:"Team access",
  StaffInvitation:"Team invitation",CompanySettings:"Company profile",ContentEntry:"Website content",
  Product:"Product",Category:"Product category",Service:"Service",StockMovement:"Stock adjustment",
  MediaAsset:"Media file",Customer:"Customer",CustomerRequest:"Customer request",DeliveryRecord:"Delivery",
  QuotationVersion:"Quotation",DocumentVersion:"Business document",CreditNote:"Credit note",Sale:"Sale",
  SaleReturn:"Sale return",RefundRecord:"Refund",PaymentRecord:"Payment",PaymentMethod:"Payment method",
  EmailTemplate:"Email template",EmailMessage:"Email",CareerApplication:"Job application",InternalTask:"Task",
};

function knownLabel(map:Record<string,string>,key:string,fallback:string){
  return Object.hasOwn(map,key)?map[key]:fallback;
}
function record(value:unknown):Record<string,unknown>{
  return value&&typeof value==="object"&&!Array.isArray(value)?value as Record<string,unknown>:{};
}
function role(value:unknown):RoleKind|undefined{
  return roleKinds.find(kind=>kind===value);
}
function reference(value:unknown){
  return typeof value==="string"&&/^[A-Z]{2,8}-[A-Z0-9-]{2,35}$/.test(value)?value:null;
}

export function describeActivity(
  event:{action:string;entityType:string;metadata:unknown;actor?:unknown},
  targetName?:string,
  document?:{kind:string;reference:string|null},
):Pick<ActivityPage["rows"][number],"action"|"details"|"status"> {
  const meta=record(event.metadata);
  let action=knownLabel(actions,event.action,"Recorded business activity");
  let target=targetName||knownLabel(resources,event.entityType,"Business workspace");
  const ref=reference(document?.reference)??reference(meta.reference)??reference(meta.number);
  let status:ActivityPage["rows"][number]["status"]=meta.failed===true||meta.success===false?"Unsuccessful":"Completed";
  if(event.action==="auth.sign-in.email"&&status==="Unsuccessful")action="Sign-in attempt failed";
  else if(event.action==="auth.sign-in.email"&&!event.actor){
    action="Sign-in attempt recorded";
    status="Recorded";
  }else if(event.action==="user.access.update"){
    const before=record(meta.before),after=record(meta.after);
    const from=role(before.role),to=role(after.role);
    const was=before.status??(before.active===false?"deactivated":"active");
    const now=after.status??(after.active===false?"deactivated":"active");
    action=was!==now&&now==="suspended"?(to==="STAFF"?"Suspended Staff account":"Suspended user account"):
      was==="suspended"&&now==="active"?"Restored user from suspension":
      was!==now&&now==="deactivated"?"Deactivated user":
      was==="deactivated"&&now==="active"?"Reactivated user":
      from&&to&&from!==to?(to==="ADMIN"||from==="CUSTOMER"&&to==="STAFF"
        ?`Promoted user to ${roleLabels[to]}`:`Changed user role to ${roleLabels[to]}`):"Updated user access";
  }else if(event.action==="staff.invite.create"&&meta.purpose==="RESET")action="Prepared password reset link";
  else if(event.action==="staff.onboarding.complete"&&meta.rootBootstrap===true)action="Activated Super Admin account";
  else if(event.action==="staff.onboarding.complete"&&meta.purpose==="RESET")action="Reset account password";
  else if(event.action==="document.archive"){
    const kindKey=document?.kind??(typeof meta.kind==="string"?meta.kind:"");
    const kind=knownLabel({MEMO:"Sales Memo",INVOICE:"Invoice",RECEIPT:"Receipt",CHALLAN:"Delivery Note"},kindKey,"document");
    const label=meta.resource==="quotations"?"Quotation":kind;
    action=`Generated ${label} PDF`;
    target=label==="document"?"Business document":label;
  }
  if(!Object.hasOwn(actions,event.action)&&event.action!=="user.access.update"&&status==="Completed")status="Recorded";
  return {action,details:ref?`${target} · ${ref}`:target,status};
}
