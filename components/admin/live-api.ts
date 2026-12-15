"use client";
import {useCallback,useEffect,useState} from "react";
import {AdminApiError,formatAdminError} from "@/lib/admin/format-error";
import {englishContent} from "@/lib/business/english-content";

export async function api<T>(path:string,method="GET",body?:unknown,signal?:AbortSignal):Promise<T> {
  const contentWrite=method!=="GET"&&/^(?:content|projects|products|categories|services|company|editorial)(?:\/|\?|$)/.test(path);
  const response=await fetch(`/api/admin/${path}`,{method,cache:"no-store",signal,headers:body===undefined?{}:{"Content-Type":"application/json"},...(body===undefined?{}:{body:JSON.stringify(contentWrite?englishContent(body):body)})});
  const result=await response.json().catch(()=>({})) as {error?:string;issues?:{path?:(string|number)[];message?:string;code?:string}[]};
  if(!response.ok){
    if(response.status===401){
      location.replace(new URL(`/login`,location.origin).href);
    }
    const message=formatAdminError({status:response.status,error:result.error,issues:result.issues});
    throw new AdminApiError(message,typeof result.error==="string"?result.error:undefined,response.status);
  }
  return result as T;
}
export function useRemote<T>(path:string|null,initial?:{path:string;data:T}) {
  const [data,setData]=useState<T|null>(null),[error,setError]=useState(''),[loading,setLoading]=useState(true),[revision,setRevision]=useState(0),[loadedPath,setLoadedPath]=useState<string|null>(null);
  const seed=revision===0&&loadedPath===null&&initial?.path===path?initial:undefined;
  const seeded=seed!==undefined;
  useEffect(()=>{let active=true;if(!path||seeded)return;const controller=new AbortController();api<T>(path,"GET",undefined,controller.signal).then(result=>{if(active){setData(result);setError('');}}).catch(e=>{if(active&&!(e instanceof DOMException&&e.name==='AbortError')){setData(null);setError(formatAdminError(e));}}).finally(()=>{if(active){setLoading(false);setLoadedPath(path);}});return()=>{active=false;controller.abort();};},[path,revision,seeded]);
  const reload=useCallback(()=>{setLoading(true);setRevision(v=>v+1);},[]);
  return {data:seed?seed.data:loadedPath===path?data:null,setData,reload,error:loadedPath===path?error:'',loading:!seeded&&!!path&&(loading||loadedPath!==path)};
}
