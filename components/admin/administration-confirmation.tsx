"use client";

import {createContext,useCallback,useContext,useEffect,useRef,useState,type FormEvent,type ReactNode} from "react";
import {useRouter} from "next/navigation";
import {requiresMfa,type AccessProfile} from "@/lib/business/access";
import {Button,Field} from "./ui";

type Confirmation={summary:string;run:(code:string)=>Promise<void>};
const ConfirmationContext=createContext<((request:Confirmation)=>void)|null>(null);
export function useAdministrationConfirmation(){
  const confirm=useContext(ConfirmationContext);
  if(!confirm)throw new Error("Administration confirmation requires a workspace.");
  return confirm;
}

const errors:Record<string,string>={
  ADMIN_MFA_SETUP_REQUIRED:"Set up your authenticator app before making administration changes.",
  ADMIN_MFA_CODE_REQUIRED:"Enter the six digits from your authenticator app.",
  ADMIN_MFA_CODE_INVALID:"That code didn’t match or has expired. Try the current code in your authenticator app.",
  ADMIN_MFA_CODE_USED:"That code already confirmed a change. Wait for a new code and try again.",
  ADMIN_MFA_UNAVAILABLE:"Your authenticator could not be verified. Sign in again and check your account security.",
  TRY_AGAIN_LATER:"Too many attempts. Wait a few minutes before trying again.",
  USER_CHANGE_FORBIDDEN:"You do not have permission to change this account.",
  PASSWORD_RESET_FORBIDDEN:"You cannot reset this person’s password.",
  USER_ACCESS_UNCHANGED:"The account already has this access.",
  PHONE_REQUIRED:"This person must add a phone number before joining the team.",
  IDENTITY_UNAVAILABLE:"That phone number or email is already in use.",
  STALE_REVISION:"Someone else changed these settings. Reload the page before trying again.",
  ACCOUNT_SUSPENDED:"Restore access to this account before resetting its password.",
};
import {AdminApiError,formatAdminError} from "@/lib/admin/format-error";

function explainError(thrown:unknown){
  const code=thrown instanceof AdminApiError&&thrown.code?thrown.code:thrown instanceof Error?thrown.message:"";
  return Object.hasOwn(errors,code)?errors[code]:formatAdminError(thrown);
}

export function AdministrationConfirmationProvider({
  children,
  actor,
  locale="en",
}:{
  children:ReactNode;
  actor?:AccessProfile;
  locale?:"en"|"bn";
}){
  const router=useRouter();
  const [request,setRequest]=useState<Confirmation|null>(null);
  const setupHref=`/${locale}/security/mfa-setup`;
  const unenrolledAdmin=Boolean(actor?.kind&&requiresMfa(actor.kind)&&actor.mfaEnrolled===false);

  const openConfirmation=useCallback((next:Confirmation)=>{
    if(unenrolledAdmin){
      void next.run("").catch(thrown=>{
        const code=thrown instanceof AdminApiError&&thrown.code?thrown.code:thrown instanceof Error?thrown.message:"";
        if(code==="ADMIN_MFA_SETUP_REQUIRED"){
          router.push(setupHref);
          return;
        }
        setRequest(next);
      });
      return;
    }
    setRequest(next);
  },[unenrolledAdmin,router,setupHref]);

  return <ConfirmationContext.Provider value={openConfirmation}>
    {children}
    {request&&<ConfirmationDialog request={request} onSetupRequired={()=>router.push(setupHref)} close={()=>setRequest(null)}/>}
  </ConfirmationContext.Provider>;
}

function ConfirmationDialog({request,onSetupRequired,close}:{request:Confirmation;onSetupRequired:()=>void;close:()=>void}){
  const dialog=useRef<HTMLDialogElement>(null);
  const input=useRef<HTMLInputElement>(null);
  const submitting=useRef(false);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  useEffect(()=>{
    const element=dialog.current;
    element?.showModal();
    input.current?.focus();
    return ()=>element?.close();
  },[]);
  async function submit(event:FormEvent<HTMLFormElement>){
    event.preventDefault();
    if(submitting.current||!input.current)return;
    submitting.current=true;
    setBusy(true);
    setError("");
    try{
      await request.run(input.current.value);
      close();
    }catch(thrown){
      if(thrown instanceof Error&&thrown.message==="ADMIN_MFA_SETUP_REQUIRED"){
        close();
        onSetupRequired();
        return;
      }
      setError(explainError(thrown));
      input.current.value="";
      requestAnimationFrame(()=>input.current?.focus());
    }finally{
      submitting.current=false;
      setBusy(false);
    }
  }
  return <dialog ref={dialog} className="a-administration-dialog" aria-labelledby="administration-confirm-title"
    onCancel={event=>{event.preventDefault();if(!submitting.current)close();}}>
    <form onSubmit={submit}>
      <h2 id="administration-confirm-title">Confirm with Authenticator Code</h2>
      <p>{request.summary}</p>
      <Field label="Authenticator code">
        <input ref={input} name="mfaCode" aria-label="Authenticator code" type="text" inputMode="numeric"
          autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} required disabled={busy}
          aria-describedby={error?"administration-confirm-error":undefined} aria-invalid={Boolean(error)}/>
      </Field>
      {error&&<p id="administration-confirm-error" role="alert">{error}</p>}
      <div className="a-register-actions">
        <Button secondary disabled={busy} onClick={close}>Cancel</Button>
        <button className="a-button" type="submit" disabled={busy}>{busy?"Confirming…":"Confirm action"}</button>
      </div>
    </form>
  </dialog>;
}
