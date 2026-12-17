"use client";
import {createContext,useContext,type ReactNode,useEffect,useState} from "react";
import {usePathname} from "next/navigation";
import {staticSnapshot,type PublicSnapshot} from "@/lib/public-snapshot";
import type {PublicCatalogPrices} from "@/lib/business/public-pricing";
import {dictionaries,type Locale} from "@/lib/i18n";
const PublishedContext=createContext<PublicSnapshot>(staticSnapshot);
export function PublishedProvider({value,children}:{value:PublicSnapshot;children:ReactNode}){
  const [catalog,setCatalog]=useState<Pick<PublicSnapshot,"products"|"showPublicPrice">>({products:value.products,showPublicPrice:value.showPublicPrice});
  const pathname=usePathname();
  useEffect(()=>{
    if(pathname.includes('/admin'))return;
    let active=true,controller:AbortController|null=null;
    async function refresh(){
      if(document.visibilityState==='hidden'||controller)return;
      controller=new AbortController();
      try{
        const response=await fetch('/api/catalog',{cache:'no-store',signal:controller.signal});
        if(!response.ok)throw new Error('Catalog unavailable');
        const next=await response.json() as PublicCatalogPrices;
        const prices=new Map(next.products.map(product=>[product.slug,product]));
        const updated={products:value.products.filter(product=>prices.has(product.slug)).map(product=>({...product,publicPrice:prices.get(product.slug)?.publicPrice,availabilityStatus:prices.get(product.slug)?.availabilityStatus,availableStock:prices.get(product.slug)?.availableStock})),showPublicPrice:next.showPublicPrice};
        if(active)setCatalog(previous=>JSON.stringify(previous)===JSON.stringify(updated)?previous:updated);
      }catch{
        // Fail closed: stale public prices should not survive a failed refresh.
        if(active)setCatalog(previous=>previous.products.some(product=>product.publicPrice)?{products:previous.products.map(product=>({...product,publicPrice:undefined})),showPublicPrice:false}:previous);
      }finally{controller=null;}
    }
    void refresh();
    const timer=setInterval(()=>void refresh(),5000);
    const onFocus=()=>void refresh();
    window.addEventListener('focus',onFocus);document.addEventListener('visibilitychange',onFocus);
    return()=>{active=false;controller?.abort();clearInterval(timer);window.removeEventListener('focus',onFocus);document.removeEventListener('visibilitychange',onFocus);};
  },[pathname,value.products]);
  return <PublishedContext.Provider value={{...value,...catalog}}>{children}</PublishedContext.Provider>;
}
export const usePublished=()=>useContext(PublishedContext);
export function useSiteCopy(locale:Locale){
  const data=usePublished(),path=usePathname().split('/').filter(Boolean)[0]||'home';
  return {...dictionaries[locale],...data.pages.global?.[locale]?.body.copy,...data.pages[path]?.[locale]?.body.copy} as typeof dictionaries[typeof locale];
}
