"use client";

import {useCallback,useSyncExternalStore} from "react";
import {useSearchParams} from "next/navigation";
import {roleLabels,type RoleKind} from "@/lib/business/access";
import type {PageInfo} from "@/lib/business/administration";
import {Button} from "./ui";

const TAB_EVENT="aia-tab-change";

function subscribeLocation(callback:()=>void){
  window.addEventListener("popstate",callback);
  window.addEventListener(TAB_EVENT,callback);
  return ()=>{
    window.removeEventListener("popstate",callback);
    window.removeEventListener(TAB_EVENT,callback);
  };
}

export function notifyUrlTabChange(){
  if(typeof window!=="undefined")window.dispatchEvent(new Event(TAB_EVENT));
}

export function useUrlTab<T extends string>(resolve:(raw:string|null)=>T):[T,(id:string,href:string)=>void]{
  const searchParams=useSearchParams();
  const serverTab=resolve(searchParams.get("tab"));
  const active=useSyncExternalStore(
    subscribeLocation,
    ()=>resolve(new URLSearchParams(window.location.search).get("tab")),
    ()=>serverTab,
  );
  const select=useCallback((_id:string,href:string)=>{
    history.pushState(history.state,"",href);
    notifyUrlTabChange();
  },[]);
  return [active,select];
}

export function RoleBadge({role}:{role:RoleKind}){
  return <span className="a-administration-badge" data-role={role}>{roleLabels[role]}</span>;
}

export function AdministrationTabs({label,base,active,tabs,onSelect}:{
  label:string;
  base:string;
  active:string;
  tabs:readonly {id:string;label:string}[];
  onSelect?:(id:string,href:string)=>void;
}){
  return <nav className="a-administration-tabs" aria-label={label}>
    {tabs.map((tab,index)=>{
      const href=index===0?base:`${base}?tab=${tab.id}`;
      return <a key={tab.id} href={href} aria-current={tab.id===active?"page":undefined}
        onClick={event=>{
          if(!onSelect||event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
          event.preventDefault();
          onSelect(tab.id,href);
        }}>{tab.label}</a>;
    })}
  </nav>;
}

export function AdministrationPagination({info,change,disabled=false}:{
  info:PageInfo;change:(page:number)=>void;disabled?:boolean;
}){
  return <nav className="a-administration-pagination" aria-label="Table pagination">
    <span>{info.page>info.pageCount?"No results on this page":`Page ${info.page} of ${info.pageCount}`}</span>
    <Button secondary disabled={disabled||info.page===1} onClick={()=>change(info.page-1)}>Previous</Button>
    <Button secondary disabled={disabled||info.page>=info.pageCount} onClick={()=>change(info.page+1)}>Next</Button>
  </nav>;
}

export function AdministrationError({retry,children}:{retry:()=>void;children:string}){
  return <div className="a-administration-message" role="alert">
    <p>{children}</p><Button secondary onClick={retry}>Try again</Button>
  </div>;
}
