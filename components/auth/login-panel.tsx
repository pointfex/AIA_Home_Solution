"use client";

import Image from "@/components/ui/image";
import Link from "next/link";
import {useId,useState,type FormEvent} from "react";
import {Icon} from "@/components/ui/icon";
import {brandingDefaults} from "@/lib/branding";
import {
  EMAIL_MAX,
  evaluatePasswordStrength,
  FULL_NAME_MAX,
  FULL_NAME_MIN,
  normalizePhone,
  PASSWORD_MAX,
  PASSWORD_MIN,
  validateFullName,
  validateOptionalEmail,
  validateStrongPassword,
} from "@/lib/business/auth-identity.mjs";
import {href,type Locale} from "@/lib/i18n";
import {media} from "@/lib/public-content";
import {ThemeToggle} from "@/components/site/theme-toggle";

type AuthMode="signin"|"register";
type FieldErrors={
  name?:string;
  phone?:string;
  email?:string;
  identifier?:string;
  password?:string;
  confirmPassword?:string;
};

const apiErrors:Record<string,string>={
  INVALID_INPUT:"Please review the highlighted fields and try again.",
  INVALID_EMAIL_OR_PASSWORD:"Incorrect phone number, email, or password.",
  INVALID_EMAIL:"Enter a valid phone number or email address.",
  INVALID_PASSWORD:"Incorrect password. Please try again.",
  FAILED_TO_CREATE_SESSION:"This account is currently suspended or deactivated. Contact an administrator.",
  ACCOUNT_SUSPENDED:"This account is currently suspended. Contact an administrator for assistance.",
  ACCOUNT_DEACTIVATED:"This account has been deactivated. Contact an administrator for assistance.",
  PHONE_ALREADY_REGISTERED:"This phone number is already registered. Sign in instead.",
  EMAIL_ALREADY_REGISTERED:"This email address is already registered. Sign in instead.",
  IDENTITY_UNAVAILABLE:"This phone number or email is already in use.",
  PHONE_ALREADY_BOUND:"A phone number is already linked to this account.",
  TRY_AGAIN_LATER:"Too many attempts. Please wait 15 minutes and try again.",
  TOO_MANY_REQUESTS:"Too many sign-in attempts. Please wait a moment and try again.",
  AUTHENTICATION_NOT_CONFIGURED:"Sign-in is not configured in this environment.",
  AUTHENTICATION_UNAVAILABLE:"Authentication service is temporarily unavailable. Please try again.",
  GOOGLE_UNAVAILABLE:"Google sign-in is not available in this environment.",
};

function GoogleMark(){
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
      <path fill="var(--sf-oauth-blue)" d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47a5.54 5.54 0 0 1-2.4 3.63v3.01h3.89c2.28-2.1 3.53-5.19 3.53-8.88Z"/>
      <path fill="var(--sf-oauth-green)" d="M12 24c3.24 0 5.95-1.07 7.94-2.9l-3.89-3.01c-1.07.72-2.45 1.15-4.05 1.15-3.12 0-5.77-2.11-6.72-4.96H1.27v3.11A12 12 0 0 0 12 24Z"/>
      <path fill="var(--sf-oauth-yellow)" d="M5.28 14.28A7.2 7.2 0 0 1 4.9 12c0-.79.14-1.56.38-2.28V6.61H1.27A12 12 0 0 0 0 12c0 1.94.46 3.77 1.27 5.39l4.01-3.11Z"/>
      <path fill="var(--sf-oauth-red)" d="M12 4.76c1.76 0 3.34.61 4.58 1.79l3.43-3.43C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.27 6.61l4.01 3.11C6.23 6.87 8.88 4.76 12 4.76Z"/>
    </svg>
  );
}

function PhoneIcon(){
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.127.96.361 1.903.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.907.339 1.85.573 2.81.7A2 2 0 0 1 22 16.92Z"/>
    </svg>
  );
}

export function LoginPanel({
  locale,
  configured,
  google,
  bindPhone,
  initialMessage,
  initialMessageType,
}:{
  locale:Locale;
  configured:boolean;
  google:boolean;
  bindPhone:boolean;
  initialMessage:string;
  initialMessageType?:"error"|"success";
}) {
  const baseId=useId();
  const [mode,setMode]=useState<AuthMode>("signin");
  const [name,setName]=useState("");
  const [phone,setPhone]=useState("");
  const [email,setEmail]=useState("");
  const [identifier,setIdentifier]=useState("");
  const [password,setPassword]=useState("");
  const [confirmPassword,setConfirmPassword]=useState("");
  const [showPassword,setShowPassword]=useState(false);
  const [showConfirmPassword,setShowConfirmPassword]=useState(false);
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState(initialMessage);
  const [messageTone,setMessageTone]=useState<"error"|"success">(initialMessageType??"error");
  const [fieldErrors,setFieldErrors]=useState<FieldErrors>({});

  const prefix=`/`;
  const isRegister=mode==="register"&&!bindPhone;
  const strength=evaluatePasswordStrength(password);

  function switchMode(next:AuthMode){
    if(busy||next===mode)return;
    setMode(next);
    setMessage("");
    setFieldErrors({});
    setPassword("");
    setConfirmPassword("");
    setShowPassword(false);
    setShowConfirmPassword(false);
  }

  function clearError(field:keyof FieldErrors){
    setFieldErrors(prev=>(prev[field]?{...prev,[field]:undefined}:prev));
    if(message)setMessage("");
  }

  async function send(path:string,body:Record<string,string>) {
    const response=await fetch(`/api/auth/${path}`,{
      method:"POST",
      headers:{"Content-Type":"application/json"},
      body:JSON.stringify(body),
    });
    const data=await response.json().catch(()=>({})) as {error?:string;code?:string;message?:string;url?:string};
    if(!response.ok){
      const code=data.error||data.code||"";
      const mapped=apiErrors[code];
      const fallback=path==="sign-in/email"
        ? "Sign-in failed. Check your phone number or email and password."
        : "The request could not be completed. Please try again.";
      throw new Error(mapped||(code==="INVALID_INPUT"&&data.message?data.message:fallback));
    }
    return data;
  }

  function validateForm():FieldErrors{
    const errors:FieldErrors={};
    if(bindPhone){
      if(!normalizePhone(phone)){
        errors.phone="Enter a valid Bangladesh (01XXXXXXXXX / +8801XXXXXXXXX) or international phone number.";
      }
      return errors;
    }
    if(isRegister){
      const nameCheck=validateFullName(name);
      if(!nameCheck.ok)errors.name=nameCheck.error;
      if(!normalizePhone(phone)){
        errors.phone="Enter a valid Bangladesh (01XXXXXXXXX / +8801XXXXXXXXX) or international phone number.";
      }
      const emailCheck=validateOptionalEmail(email);
      if(!emailCheck.ok)errors.email=emailCheck.error;
      const passwordCheck=validateStrongPassword(password);
      if(!passwordCheck.ok)errors.password=passwordCheck.error;
      if(!confirmPassword){
        errors.confirmPassword="Confirm your password.";
      }else if(password!==confirmPassword){
        errors.confirmPassword="Passwords do not match.";
      }
      return errors;
    }
    const trimmedIdentifier=identifier.trim();
    if(!trimmedIdentifier){
      errors.identifier="Enter your phone number or email address.";
    }else if(!normalizePhone(trimmedIdentifier)){
      const emailCheck=validateOptionalEmail(trimmedIdentifier);
      if(!emailCheck.ok||!emailCheck.value){
        errors.identifier="Enter a valid phone number or email address.";
      }
    }
    if(!password){
      errors.password="Enter your password.";
    }
    return errors;
  }

  async function submit(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if(busy||!configured)return;
    const errors=validateForm();
    if(Object.values(errors).some(Boolean)){
      setFieldErrors(errors);
      setMessage("Please fix the highlighted fields before continuing.");
      setMessageTone("error");
      const form = event.currentTarget;
      requestAnimationFrame(() => form.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());
      return;
    }
    setBusy(true);
    setMessage("");
    setFieldErrors({});
    try{
      if(bindPhone){
        await send("bind-phone",{phone:normalizePhone(phone)!});
        location.replace(`${prefix}/login`);
        return;
      }
      if(isRegister){
        const cleanName=validateFullName(name);
        const cleanEmail=validateOptionalEmail(email);
        if(!cleanName.ok||!cleanEmail.ok)throw new Error("Please review the highlighted fields and try again.");
        await send("register",{
          name:cleanName.value,
          phone:normalizePhone(phone)!,
          password,
          ...(cleanEmail.value?{email:cleanEmail.value}:{}),
        });
        location.replace(`${prefix}/login?registered=1`);
        return;
      }
      await send("sign-in/email",{email:identifier.trim(),password});
      location.replace(`${prefix}/login`);
    }catch(error){
      setMessage(error instanceof Error?error.message:"The request could not be completed. Please try again.");
      setMessageTone("error");
      setBusy(false);
    }
  }

  async function continueWithGoogle(){
    if(busy||!configured)return;
    setBusy(true);
    setMessage("");
    setFieldErrors({});
    try{
      const data=await send("sign-in/social",{provider:"google"});
      if(!data.url)throw new Error("Google sign-in is unavailable right now.");
      const url=new URL(data.url);
      if(url.origin!=="https://accounts.google.com"||url.searchParams.get("prompt")!=="select_account")throw new Error("Google sign-in is unavailable.");
      location.assign(url.href);
    }catch(error){
      setMessage(error instanceof Error?error.message:"Google sign-in could not be started.");
      setMessageTone("error");
      setBusy(false);
    }
  }

  const title=bindPhone?"Add your phone number":isRegister?"Create your account":"Sign in";
  const subtitle=bindPhone
    ?"Finish setting up your account."
    :isRegister
      ?"Get started with your account."
      :"Access your secure workspace.";
  const logo=brandingDefaults.header.light;

  return (
    <main id="main-content" className="auth-page account-auth" lang="en">
      <aside className="auth-art" aria-label="Brand showcase">
        <div className="auth-art-image"><Image src={media.home.src} alt="" fill sizes="46vw" loading="eager"/></div>
        <div className="auth-art-shade"/>
        <div className="auth-art-frame">
          <div>
            <p className="auth-art-eyebrow">AI Home Solution BD Limited</p>
            <div className="auth-art-copy-block">
              <h2>Architectural lighting &amp; smart living.</h2>
            </div>
          </div>
        </div>
      </aside>

      <div className="auth-content">
        <div className="auth-top">
          <Link className="auth-back-link" href={href(locale)}>
            <Icon name="arrow"/>
            Back to Website
          </Link>
          <ThemeToggle className="auth-theme-toggle button button-outline" />
        </div>

        <div className="auth-card-shell">
          <section className="auth-card" aria-labelledby={`${baseId}-title`}>
            <header className="auth-brand-header">
              <Image
                src={logo.src}
                width={logo.width}
                height={logo.height}
                alt="AIA Home Solutions BD"
                className="auth-brand-logo"
                unoptimized
                priority
              />
              <div className="auth-brand-meta">
                <strong>AI Home Solution BD Limited</strong>
                <span>Client &amp; Business Portal</span>
              </div>
            </header>

            {!bindPhone&&(
              <div className="auth-mode-tabs" role="group" aria-label="Account options">
                <button
                  type="button"
                  aria-pressed={!isRegister}
                  className="auth-mode-tab"
                  disabled={busy}
                  onClick={()=>switchMode("signin")}
                >
                  Sign In
                </button>
                <button
                  type="button"
                  aria-pressed={isRegister}
                  className="auth-mode-tab"
                  disabled={busy}
                  onClick={()=>switchMode("register")}
                >
                  Create Account
                </button>
              </div>
            )}

            <div className="auth-heading">
              <h1 id={`${baseId}-title`}>{title}</h1>
              <p>{subtitle}</p>
            </div>

            {!configured&&(
              <p className="auth-alert" data-tone="error" role="status">
                Account access is currently unavailable in this environment.
              </p>
            )}

            {message&&(
              <p className="auth-alert" data-tone={messageTone} role={messageTone==="error"?"alert":"status"}>
                {message}
              </p>
            )}

            {google&&configured&&!bindPhone&&(
              <>
                <button
                  type="button"
                  className="auth-google-btn"
                  disabled={busy}
                  onClick={()=>void continueWithGoogle()}
                >
                  <GoogleMark/>
                  <span>Continue with Google</span>
                </button>
                <div className="auth-divider" role="separator">
                  <span>{isRegister?"or use your phone":"or use phone or email"}</span>
                </div>
              </>
            )}

            <form onSubmit={submit} noValidate aria-busy={busy} aria-labelledby={`${baseId}-title`}>
              <fieldset disabled={busy||!configured}>
                <legend className="sr-only">{title}</legend>

                {isRegister&&(
                  <label className="field" htmlFor={`${baseId}-name`}>
                    <span>Full name</span>
                    <span className="auth-input-wrap">
                      <span className="auth-input-icon"><Icon name="user"/></span>
                      <input
                        id={`${baseId}-name`}
                        name="name"
                        type="text"
                        autoComplete="name"
                        required
                        minLength={FULL_NAME_MIN}
                        maxLength={FULL_NAME_MAX}
                        placeholder="e.g. Tariqul Islam"
                        value={name}
                        aria-invalid={Boolean(fieldErrors.name)}
                        aria-describedby={fieldErrors.name?`${baseId}-name-error`:undefined}
                        onChange={event=>{setName(event.target.value);clearError("name");}}
                      />
                    </span>
                    {fieldErrors.name&&(
                      <span id={`${baseId}-name-error`} className="auth-field-error" role="alert">{fieldErrors.name}</span>
                    )}
                  </label>
                )}

                {(isRegister||bindPhone)&&(
                  <label className="field" htmlFor={`${baseId}-phone`}>
                    <span>Phone number</span>
                    <span className="auth-input-wrap">
                      <span className="auth-input-icon"><PhoneIcon/></span>
                      <input
                        id={`${baseId}-phone`}
                        name="phone"
                        type="tel"
                        inputMode="tel"
                        autoComplete="tel"
                        required
                        maxLength={40}
                        placeholder="e.g. +880 17XX XXXXXX"
                        value={phone}
                        aria-invalid={Boolean(fieldErrors.phone)}
                        aria-describedby={fieldErrors.phone?`${baseId}-phone-error`:undefined}
                        onChange={event=>{setPhone(event.target.value);clearError("phone");}}
                      />
                    </span>
                    {fieldErrors.phone&&(
                      <span id={`${baseId}-phone-error`} className="auth-field-error" role="alert">{fieldErrors.phone}</span>
                    )}
                  </label>
                )}

                {isRegister&&(
                  <label className="field" htmlFor={`${baseId}-email`}>
                    <span className="field-label-row">
                      <span>Email address</span>
                      <span className="field-optional">Optional</span>
                    </span>
                    <span className="auth-input-wrap">
                      <span className="auth-input-icon"><Icon name="mail"/></span>
                      <input
                        id={`${baseId}-email`}
                        name="email"
                        type="email"
                        autoComplete="email"
                        spellCheck={false}
                        autoCapitalize="none"
                        maxLength={EMAIL_MAX}
                        placeholder="name@company.com"
                        value={email}
                        aria-invalid={Boolean(fieldErrors.email)}
                        aria-describedby={fieldErrors.email?`${baseId}-email-error`:undefined}
                        onChange={event=>{setEmail(event.target.value);clearError("email");}}
                      />
                    </span>
                    {fieldErrors.email&&(
                      <span id={`${baseId}-email-error`} className="auth-field-error" role="alert">{fieldErrors.email}</span>
                    )}
                  </label>
                )}

                {!isRegister&&!bindPhone&&(
                  <label className="field" htmlFor={`${baseId}-identifier`}>
                    <span>Phone number or email</span>
                    <span className="auth-input-wrap">
                      <span className="auth-input-icon"><Icon name="user"/></span>
                      <input
                        id={`${baseId}-identifier`}
                        name="identifier"
                        type="text"
                        autoComplete="username"
                        required
                        maxLength={EMAIL_MAX}
                        spellCheck={false}
                        autoCapitalize="none"
                        placeholder="017XXXXXXXX or name@company.com"
                        value={identifier}
                        aria-invalid={Boolean(fieldErrors.identifier)}
                        aria-describedby={fieldErrors.identifier?`${baseId}-identifier-error`:undefined}
                        onChange={event=>{setIdentifier(event.target.value);clearError("identifier");}}
                      />
                    </span>
                    {fieldErrors.identifier&&(
                      <span id={`${baseId}-identifier-error`} className="auth-field-error" role="alert">{fieldErrors.identifier}</span>
                    )}
                  </label>
                )}

                {!bindPhone&&(
                  <label className="field" htmlFor={`${baseId}-password`}>
                    <span>Password</span>
                    <span className="auth-input-wrap has-toggle">
                      <span className="auth-input-icon"><Icon name="lock"/></span>
                      <input
                        id={`${baseId}-password`}
                        name="password"
                        type={showPassword?"text":"password"}
                        autoComplete={isRegister?"new-password":"current-password" /* fes:allow-secret HTML autofill field purpose */}
                        required
                        minLength={isRegister?PASSWORD_MIN:1}
                        maxLength={isRegister?PASSWORD_MAX:128}
                        placeholder={isRegister?"Create a strong password":"Enter your password"}
                        value={password}
                        aria-invalid={Boolean(fieldErrors.password)}
                        aria-describedby={fieldErrors.password?`${baseId}-password-error`:undefined}
                        onChange={event=>{setPassword(event.target.value);clearError("password");}}
                      />
                      <button
                        type="button"
                        className="icon-button"
                        aria-label={showPassword?"Hide password":"Show password"}
                        aria-pressed={showPassword}
                        onClick={()=>setShowPassword(prev=>!prev)}
                      >
                        <Icon name={showPassword?"eyeOff":"eye"}/>
                      </button>
                    </span>
                    {fieldErrors.password&&(
                      <span id={`${baseId}-password-error`} className="auth-field-error" role="alert">{fieldErrors.password}</span>
                    )}
                  </label>
                )}

                {isRegister&&(
                  <>
                    {password && <div className="auth-strength">
                      <div className="auth-strength-head">
                        <span>Password strength</span>
                        <span className="auth-strength-label" data-level={strength.label} role="status">
                          {strength.label}
                        </span>
                      </div>
                      <div className="auth-strength-bars" data-score={strength.score} aria-hidden="true">
                        <span/><span/><span/><span/><span/>
                      </div>
                      <ul className="auth-strength-list">
                        <li data-met={strength.checks.length}><Icon name="check"/>8–72 characters</li>
                        <li data-met={strength.checks.uppercase&&strength.checks.lowercase}><Icon name="check"/>Upper &amp; lowercase</li>
                        <li data-met={strength.checks.number}><Icon name="check"/>At least 1 number</li>
                        <li data-met={strength.checks.special}><Icon name="check"/>Special character</li>
                      </ul>
                    </div>}

                    <label className="field" htmlFor={`${baseId}-confirm`}>
                      <span>Confirm password</span>
                      <span className="auth-input-wrap has-toggle">
                        <span className="auth-input-icon"><Icon name="lock"/></span>
                        <input
                          id={`${baseId}-confirm`}
                          name="confirmPassword"
                          type={showConfirmPassword?"text":"password"}
                          autoComplete="new-password"
                          required
                          maxLength={PASSWORD_MAX}
                          placeholder="Re-enter your password"
                          value={confirmPassword}
                          aria-invalid={Boolean(fieldErrors.confirmPassword||(confirmPassword&&password!==confirmPassword))}
                          aria-describedby={fieldErrors.confirmPassword?`${baseId}-confirm-error`:undefined}
                          onChange={event=>{setConfirmPassword(event.target.value);clearError("confirmPassword");}}
                        />
                        <button
                          type="button"
                          className="icon-button"
                          aria-label={showConfirmPassword?"Hide confirm password":"Show confirm password"}
                          aria-pressed={showConfirmPassword}
                          onClick={()=>setShowConfirmPassword(prev=>!prev)}
                        >
                          <Icon name={showConfirmPassword?"eyeOff":"eye"}/>
                        </button>
                      </span>
                      {fieldErrors.confirmPassword?(
                        <span id={`${baseId}-confirm-error`} className="auth-field-error" role="alert">{fieldErrors.confirmPassword}</span>
                      ):confirmPassword&&password!==confirmPassword?(
                        <span className="auth-field-error">Passwords do not match.</span>
                      ):null}
                    </label>
                  </>
                )}

                <button className="auth-submit" type="submit" disabled={busy||!configured} aria-busy={busy}>
                  {busy&&<span className="auth-spinner" aria-hidden="true"/>}
                  {busy
                    ?"Please wait…"
                    :bindPhone
                      ?"Save phone number"
                      :isRegister
                        ?"Create Account"
                        :"Sign In"}
                </button>
              </fieldset>
            </form>

            {bindPhone&&(
              <div className="auth-bind-actions">
                <button
                  type="button"
                  className="text-link"
                  disabled={busy}
                  onClick={async()=>{
                    setBusy(true);
                    try{await send("sign-out",{});location.replace(`${prefix}/login`);}
                    catch(error){
                      setMessage(error instanceof Error?error.message:"Sign-out failed.");
                      setMessageTone("error");
                      setBusy(false);
                    }
                  }}
                >
                  Sign out and use another account
                </button>
              </div>
            )}
          </section>
        </div>

        <footer className="auth-bottom">
          <p>© 2026 AI Home Solution BD Limited</p>
          <nav className="auth-footer-links" aria-label="Legal and site links">
            <Link href={href(locale,"info/terms")}>Terms &amp; Conditions</Link>
            <Link href={href(locale,"info/privacy")}>Privacy Policy</Link>
            <Link href={href(locale)}>Back to Website</Link>
          </nav>
        </footer>
      </div>
    </main>
  );
}
