"use client";

import {useState} from "react";
import type {AccountAvatar} from "@/lib/business/administration";
import {googleAvatarUrl} from "@/lib/business/administration-avatar";

export function AdministrationAvatar({person}:{person:AccountAvatar}){
  const [failed,setFailed]=useState<string|null>(null);
  const image=googleAvatarUrl(person.image);
  const initials=person.displayName.trim().split(/\s+/).slice(0,2)
    .map(word=>Array.from(word)[0]??"").join("").toLocaleUpperCase("en")||"?";
  return <span className="a-account-avatar" aria-hidden="true">
    {image&&image!==failed
      // eslint-disable-next-line @next/next/no-img-element -- Browser-only Google avatar with no referrer or server-side fetch.
      ?<img src={image} alt="" width={32} height={32} referrerPolicy="no-referrer" onError={()=>setFailed(image)}/>
      :initials}
  </span>;
}
