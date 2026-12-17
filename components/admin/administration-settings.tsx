"use client";

import Link from "next/link";
import {useState,type FormEvent} from "react";
import type {z} from "zod";
import {hasAccess,requiresMfa,roleLabels,type AccessProfile} from "@/lib/business/access";
import {canAccessAdminProfile} from "@/lib/business/admin-profile";
import {companySettings} from "@/lib/business/company-settings";
import {companyInput} from "@/lib/business/validation";
import {MediaAttachmentControl} from "./media-attachment";
import {api,useRemote} from "./live-api";
import {Field} from "./ui";
import {AdministrationError,AdministrationTabs,RoleBadge,useUrlTab} from "./administration-controls";
import {useAdministrationConfirmation} from "./administration-confirmation";
import {AdminProfileSecurity} from "./admin-profile-security";
import type {AccountAvatar} from "@/lib/business/administration";

const adminTabs=[
  {id:"profile",label:"Company Profile"},
  {id:"account",label:"Profile & Security"},
  {id:"security",label:"Security & Access"},
] as const;
const standardTabs=[
  {id:"profile",label:"Company Profile"},
  {id:"security",label:"Security & Access"},
] as const;
type Profile=z.infer<typeof companyInput>;
type ProfileRecord={revision:number;name:string;contact:unknown;logoVariants:unknown;socialLinks:unknown;draft:unknown};
const contacts=[
  {key:"name",label:"Company name",type:"text",max:160},
  {key:"email",label:"Contact email",type:"email",max:254},
  {key:"phone",label:"Phone number",type:"tel",max:40},
  {key:"whatsapp",label:"WhatsApp number",type:"tel",max:40},
] as const;
const socials=[
  {key:"facebookUrl",label:"Facebook link"},{key:"instagramUrl",label:"Instagram link"},
  {key:"youtubeUrl",label:"YouTube link"},{key:"linkedinUrl",label:"LinkedIn link"},
] as const;

function companyProfile(row:ProfileRecord|null):Profile {
  const fallback:Profile={
    revision:row?.revision??0,name:row?.name??companySettings.name,address:companySettings.contact.address,
    phone:companySettings.contact.phone,email:companySettings.contact.email,whatsapp:companySettings.contact.whatsapp,
    logo:companySettings.logos.header.light.src,socialLinks:companySettings.socialLinks,
  };
  if(!row)return fallback;
  const contact=contactFields(row.contact);
  const logo=row.logoVariants&&typeof row.logoVariants==="object"&&"document" in row.logoVariants
    ?row.logoVariants.document:fallback.logo;
  const published=companyInput.safeParse({...fallback,...contact,logo,socialLinks:row.socialLinks??fallback.socialLinks});
  const draft=companyInput.safeParse(row.draft);
  const profile=draft.success?draft.data:published.success?published.data:fallback;
  return {...profile,heroYoutubeUrl:undefined,revision:row.revision};
}

function contactFields(value:unknown){
  if(!value||typeof value!=="object")return {};
  const {address,phone,email,whatsapp}=value as Partial<Profile>;
  return {...(address?{address}:{}),...(typeof phone==="string"?{phone}:{}),
    ...(typeof email==="string"?{email}:{}),...(typeof whatsapp==="string"?{whatsapp}:{})};
}

const resolveSettingsTab=(raw:string|null):"profile"|"account"|"security"=>
  raw==="account"?"account":raw==="security"?"security":"profile";

export function BusinessSettings({actor,notify,locale="en",onAvatarChange}:{actor:AccessProfile;notify:(message:string)=>void;locale?:"en"|"bn";onAvatarChange?:(avatar:AccountAvatar)=>void}){
  const adminEligible=canAccessAdminProfile(actor);
  const [rawSection,selectSection]=useUrlTab(resolveSettingsTab);
  const section=rawSection==="account"&&!adminEligible?"profile":rawSection;
  return <div className="a-administration-stack">
    <AdministrationTabs label="Business settings sections" base={`/admin/settings`} active={section}
      tabs={adminEligible?adminTabs:standardTabs} onSelect={selectSection}/>
    {section==="profile"?<>
      <CompanyProfile actor={actor} notify={notify}/>
    </>:section==="account"&&adminEligible?
      <AdminProfileSecurity actor={actor} notify={notify} locale={locale} onAvatarChange={onAvatarChange}/>:
      <SecurityAccess actor={actor} locale={locale}/>}
  </div>;
}

function CompanyProfile({actor,notify}:{actor:AccessProfile;notify:(message:string)=>void}){
  const profile=useRemote<ProfileRecord|null>("company");
  const confirm=useAdministrationConfirmation();
  const [edited,setEdited]=useState<Profile|null>(null);
  const [error,setError]=useState("");
  const data=edited??companyProfile(profile.data);
  const original=companyProfile(profile.data);
  const canUpdate=hasAccess(actor,"company.update");
  const canPublish=hasAccess(actor,"company.publish");
  const comparable=(value:Profile)=>JSON.stringify({...value,revision:0});
  const hasChanges=comparable(data)!==comparable(original);

  function save(event:FormEvent<HTMLFormElement>){
    event.preventDefault();
    if(!canUpdate)return;
    const publish=(event.nativeEvent as SubmitEvent).submitter?.getAttribute("value")==="publish";
    if(publish&&!canPublish)return;
    const parsed=companyInput.safeParse(data);
    if(!parsed.success){
      setError("Check the company details, logo attachment, and links.");
      return;
    }
    setError("");
    confirm({
      summary:publish?"Publish the company profile":"Save the company profile draft",
      run:async mfaCode=>{
        const saved=await api<ProfileRecord>(publish?"company/company/publish":"company","POST",{...parsed.data,mfaCode});
        setEdited(companyProfile(saved));
        profile.reload();
        notify(publish?"Company profile published.":"Company profile draft saved.");
      },
    });
  }

  return <section className="a-panel a-panel-pad a-company-profile">
    <div className="a-administration-toolbar a-company-profile-heading">
      <div>
        <h2>Company Profile</h2>
        <p className="a-support">Update the contact details and links shown to your customers.</p>
      </div>
      {hasChanges&&<span className="a-company-profile-unsaved" role="status">Unsaved changes</span>}
    </div>
    {profile.error?<AdministrationError retry={profile.reload}>The company profile could not be loaded.</AdministrationError>:
      profile.loading?<p role="status">Loading company details…</p>:
        <form onSubmit={save}>
          <fieldset className="a-form-grid" disabled={!canUpdate}>
            {contacts.map(({key,label,type,max})=><Field key={key} label={label}>
              <input name={key} type={type} maxLength={max} required={key==="name"||key==="email"}
                value={data[key]} onChange={event=>setEdited({...data,[key]:event.target.value})}/>
            </Field>)}
            <Field label="Office address"><textarea name="officeAddress" required maxLength={1000} value={data.address.en}
              onChange={event=>setEdited({...data,address:{...data.address,en:event.target.value}})}/></Field>
            {socials.map(({key,label})=><Field key={key} label={label}>
              <input name={key} type="url" maxLength={2048} value={data.socialLinks[key]??""}
                onChange={event=>setEdited({...data,socialLinks:{...data.socialLinks,[key]:event.target.value||null}})}/>
            </Field>)}
            <MediaAttachmentControl label="Company logo" src={data.logo} actor={actor}
              removable={data.logo!==companySettings.logos.header.light.src}
              onChange={image=>setEdited({...data,logo:image?.src??companySettings.logos.header.light.src})}/>
          </fieldset>
          {error&&<p className="a-profile-alert" role="alert">{error}</p>}
          <div className="a-register-actions">
            {canUpdate&&hasChanges&&<button type="button" className="a-button a-button-secondary" onClick={()=>{setEdited(null);setError("");}}>Discard changes</button>}
            {profile.data&&canUpdate&&<button type="submit" value="draft" className="a-button a-button-secondary" disabled={!hasChanges}>Save draft</button>}
            {canUpdate&&canPublish&&<button type="submit" value="publish" className="a-button" disabled={!hasChanges}>Publish company profile</button>}
          </div>
        </form>}
  </section>;
}

type WorkspaceStatus={database:boolean;mfaEnabled:boolean;storageDriver:string;storageVerification:boolean;remotePdfConfigured:boolean;localPdfOnly:boolean};

function SecurityAccess({actor}:{actor:AccessProfile;locale:"en"|"bn"}){
  const health=useRemote<WorkspaceStatus>("system-status");
  const status=health.data;
  const fileStorage=status&&(status.storageVerification?"Ready":status.storageDriver==="unconfigured"?"Not set up":"Awaiting review");
  const printing=status&&(status.remotePdfConfigured?"Service configured":status.localPdfOnly?"Available locally":"Service not set up");
  const adminRole=Boolean(actor.kind&&requiresMfa(actor.kind));
  return <section className="a-panel a-panel-pad a-administration-role-guide">
    <h2>Security & Access</h2>
    <dl>
      <div><dt>Your role</dt><dd>{actor.kind?<RoleBadge role={actor.kind}/>:actor.roles.join(", ")}</dd></div>
      <div><dt>Two-step verification</dt><dd>{health.data?(health.data.mfaEnabled?`Required for ${roleLabels.SUPER_ADMIN} and ${roleLabels.ADMIN} actions`:"Unavailable"):"Checking…"}</dd></div>
      {adminRole&&<div><dt>Your authenticator</dt><dd>{actor.mfaEnrolled?"Active":<Link className="text-link" href={`/security/mfa-setup`}>Setup required — enroll now</Link>}</dd></div>}
      <div><dt>Workspace availability</dt><dd>{health.data?.database?"Available":health.error?"Could not be confirmed":"Checking…"}</dd></div>
      {status&&<>
        <div><dt>File storage</dt><dd>{fileStorage}</dd></div>
        <div><dt>Document printing</dt><dd>{printing}</dd></div>
      </>}
      <div><dt>Backups and restores</dt><dd>Managed by your workspace owner.</dd></div>
    </dl>
    {health.error&&<AdministrationError retry={health.reload}>Security settings could not be loaded.</AdministrationError>}
    <div className="a-register-actions">
      {adminRole&&<Link className="a-button" href={`/admin/settings?tab=account`}>Profile &amp; Security</Link>}
      <Link className={adminRole?"a-button a-button-secondary":"a-button"} href={`/security`}>Account security &amp; password</Link>
      {adminRole&&!actor.mfaEnrolled&&<Link className="a-button a-button-secondary" href={`/security/mfa-setup`}>Set up authenticator</Link>}
      <Link className="a-button a-button-secondary" href={`/admin/users`}>Manage team access</Link>
    </div>
  </section>;
}
