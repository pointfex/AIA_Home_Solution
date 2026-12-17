"use client";

import {useEffect,useState} from "react";
import {canManageUser,requiresMfa,roleKinds,roleLabels,type AccessProfile,type RoleKind} from "@/lib/business/access";
import {accountStatusLabels,type AccountStatus,type DirectoryUser,type UserDirectory} from "@/lib/business/administration";
import {api,useRemote} from "./live-api";
import {Button,Field} from "./ui";
import {AdministrationError,AdministrationPagination,RoleBadge,useUrlTab} from "./administration-controls";
import {AdministrationAvatar} from "./administration-avatar";
import {useAdministrationConfirmation} from "./administration-confirmation";
import {useConfirm} from "./confirm-dialog";

const directoryViews=[
  {id:"team",label:"Admins & Staff"},
  {id:"customers",label:"Customers"},
  {id:"all",label:"All users"},
] as const;
type View=(typeof directoryViews)[number]["id"];
type Action={label:string;summary:string;confirmTitle:string;confirmMessage:string;destructive?:boolean;body:Record<string,string>};
const headings=["Name","Phone Number","Email","Role","MFA","Status","Manage"];

function resolveView(raw:string|null):View{
  return directoryViews.find(item=>item.id===raw)?.id??directoryViews[0].id;
}

function userActions(actor:RoleKind,user:DirectoryUser):Action[]{
  if(user.isProtectedRoot||user.role==="SUPER_ADMIN")return [];
  const action=(label:string,summary:string,confirmTitle:string,confirmMessage:string,body:Record<string,string>,destructive=false):Action=>
    ({label,summary,confirmTitle,confirmMessage,destructive,body:{userId:user.id,...body}});
  const choices=roleKinds.filter(role=>
    role!==user.role&&(user.phone!==null||role==="CUSTOMER")&&canManageUser(actor,user.role,role),
  ).map(role=>{
    const verb=roleKinds.indexOf(role)<roleKinds.indexOf(user.role)?"Promote":"Demote";
    return action(
      `Change role to ${roleLabels[role]}`,
      `${verb} ${user.displayName} to ${roleLabels[role]}`,
      "Change user role?",
      `Are you sure you want to change ${user.displayName}'s role to ${roleLabels[role]}?`,
      {role},
    );
  });
  if(!canManageUser(actor,user.role,user.role))return choices;
  const stateAction=(verb:string,status:AccountStatus,destructive=false)=>
    action(
      verb,
      `${verb} ${user.displayName}`,
      `${verb} user account?`,
      destructive
        ? `Are you sure you want to ${verb.toLowerCase()} ${user.displayName}? They will lose access immediately.`
        : `Are you sure you want to ${verb.toLowerCase()} ${user.displayName}?`,
      {status},
      destructive,
    );
  if(user.status==="active"){
    choices.push(stateAction("Suspend","suspended",true),stateAction("Deactivate","deactivated",true));
  }
  if(user.status==="suspended")choices.push(stateAction("Unsuspend","active"),stateAction("Deactivate","deactivated",true));
  if(user.status==="deactivated")choices.push(stateAction("Reactivate","active"));
  return choices;
}

export function LiveAccess({actor,notify}:{actor:AccessProfile;notify:(message:string)=>void;locale?:"en"|"bn"}){
  const [view,selectView]=useUrlTab(resolveView);
  function changeView(next:View){
    const href=next===directoryViews[0].id?"/admin/users":`/admin/users?tab=${next}`;
    selectView(next,href);
  }

  return <div className="a-administration-stack">
    <Directory key={view} actor={actor} view={view} notify={notify} changeView={changeView}/>
  </div>;
}

function Directory({actor,notify,view,changeView}:{
  actor:AccessProfile;notify:(message:string)=>void;view:View;changeView:(view:View)=>void;
}){
  const confirm=useAdministrationConfirmation();
  const confirmAction=useConfirm();
  const [page,setPage]=useState(1);
  const [search,setSearch]=useState("");
  const [query,setQuery]=useState("");
  const [openAction,setOpenAction]=useState<{userId:string;placement:"above"|"below"}|null>(null);
  const hasSearch=Boolean(search.trim());

  useEffect(()=>{
    const trimmed=search.trim();
    if(trimmed===query)return;
    const debounce=window.setTimeout(()=>{setQuery(trimmed);setPage(1);},250);
    return ()=>window.clearTimeout(debounce);
  },[search,query]);
  const params=new URLSearchParams({view,page:String(page)});
  if(query)params.set("q",query);
  const directory=useRemote<UserDirectory>(`users/directory?${params}`);
  const summary=directory.data?.summary;

  function choose(action:Action){
    confirmAction({
      title:action.confirmTitle,
      message:action.confirmMessage,
      confirmLabel:action.label,
      variant:action.destructive?"danger":"primary",
      onConfirm:()=>{
        confirm({summary:action.summary,run:async mfaCode=>{
          await api("users","POST",{...action.body,mfaCode});
          directory.reload();
          notify("Account access updated.");
        }});
      },
    });
  }

  function toggleActions(userId:string,button:HTMLButtonElement,optionCount:number){
    if(openAction?.userId===userId){setOpenAction(null);return;}
    const bounds=button.getBoundingClientRect(),panel=document.querySelector<HTMLElement>(".a-administration-directory")?.getBoundingClientRect();
    const menuHeight=Math.min(optionCount*40+16,320),below=Math.max(0,Math.min(window.innerHeight-bounds.bottom,(panel?.bottom??window.innerHeight)-bounds.bottom)),above=Math.max(0,Math.min(bounds.top,bounds.top-(panel?.top??0)));
    setOpenAction({userId,placement:below>=menuHeight||below>=above?"below":"above"});
  }

  function clearSearch(){setSearch("");setQuery("");setPage(1);}

  return <>
    <dl className="a-administration-summary a-team-summary" aria-label="Account totals">
      <div><dt>Total accounts</dt><dd>{summary?.total??"—"}</dd></div>
      <div><dt>Protected accounts</dt><dd>{summary?.protectedRoots??"—"}</dd></div>
      <div><dt>Admins</dt><dd>{summary?.admins??"—"}</dd></div>
      <div><dt>Active Staff</dt><dd>{summary?.activeStaff??"—"}</dd></div>
      <div><dt>Suspended</dt><dd>{summary?.suspended??"—"}</dd></div>
    </dl>
    <section className="a-panel a-panel-pad a-administration-directory" aria-label="Account directory">
      <div className="a-administration-filters">
        <Field label="Search"><input aria-label="Search" name="directorySearch" type="search" placeholder="Search by name, phone, or email…"
          value={search} maxLength={120} onChange={event=>setSearch(event.target.value)}/></Field>
        <Field label="Account type"><select aria-label="Account type" name="directoryView" value={view}
          onChange={event=>changeView(resolveView(event.target.value))}>
          {directoryViews.map(item=><option key={item.id} value={item.id}>{item.label}</option>)}
        </select></Field>
      </div>
      {directory.error?<AdministrationError retry={directory.reload}>The directory could not be loaded.</AdministrationError>:
        directory.loading?<p role="status">Loading accounts…</p>:directory.data&&<>
          <div className="a-directory-results"><span>Showing <strong>{directory.data.total?`${(directory.data.page-1)*20+1}–${Math.min(directory.data.page*20,directory.data.total)}`:"0"}</strong> of <strong>{directory.data.total}</strong> accounts</span>{hasSearch&&<Button secondary onClick={clearSearch}>Clear search</Button>}</div>
          <div className="a-table-wrap">
            <table className="a-table a-table-responsive">
              <caption className="sr-only">Users and team accounts</caption>
              <thead><tr>{headings.map(label=><th key={label} scope="col">{label}</th>)}</tr></thead>
              <tbody>{directory.data.rows.map(user=>{
                const options=userActions(actor.kind??"CUSTOMER",user);
                const locked=user.isProtectedRoot||user.role==="SUPER_ADMIN";
                const mfa=user.mfaEnabled?"MFA Verified":requiresMfa(user.role)?"Setup Pending":"Not Required";
                return <tr key={user.id}>
                  <td data-label="Name"><div className="a-account-identity">
                    <AdministrationAvatar person={user}/><strong>{user.displayName}</strong>
                  </div></td>
                  <td data-label="Phone Number">{user.phone??"—"}</td>
                  <td data-label="Email">{user.email??"—"}</td>
                  <td data-label="Role"><RoleBadge role={user.role}/></td>
                  <td data-label="MFA"><span className="a-administration-badge" data-state={mfa}>{mfa}</span></td>
                  <td data-label="Status"><span className="a-administration-badge" data-state={user.status}>{accountStatusLabels[user.status]}</span></td>
                  <td data-label="Manage">{locked?<span className="a-administration-badge" data-state="Protected">Protected</span>:
                    options.length>0?<div className="a-account-actions" onBlur={event=>{if(!event.currentTarget.contains(event.relatedTarget as Node|null))setOpenAction(null);}} onKeyDown={event=>{if(event.key==="Escape"){setOpenAction(null);event.currentTarget.querySelector<HTMLButtonElement>(".a-account-actions-trigger")?.focus();}}}>
                      <button className="a-account-actions-trigger" type="button" aria-label={`Manage ${user.displayName}`} aria-expanded={openAction?.userId===user.id} aria-controls={`account-actions-${user.id}`} onClick={event=>toggleActions(user.id,event.currentTarget,options.length)}>Manage <span aria-hidden="true">⌄</span></button>
                      {openAction?.userId===user.id&&<div id={`account-actions-${user.id}`} className="a-account-actions-menu" data-placement={openAction.placement}>
                        {options.map(option=><button key={option.label} type="button" data-destructive={option.destructive||undefined} onClick={()=>{setOpenAction(null);choose(option);}}>{option.label}</button>)}
                      </div>}
                    </div>:"—"}</td>
                </tr>;
              })}</tbody>
            </table>
            {!directory.data.rows.length&&<p role="status">No accounts match your filters.</p>}
          </div>
          <AdministrationPagination info={directory.data} change={setPage}/>
        </>}
    </section>
  </>;
}
