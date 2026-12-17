import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {canManageUser,hasAccess,effectiveScopes,primaryRole,requiresMfa} from '../lib/business/access.ts';
import {
  EMAIL_MAX,
  evaluatePasswordStrength,
  FULL_NAME_MAX,
  normalizePhone,
  passwordMatchesIdentity,
  PASSWORD_MAX,
  validateFullName,
  validateOptionalEmail,
  validateStrongPassword,
} from '../lib/business/auth-identity.mjs';
import {productPublicSchema,priceVisibilitySettingsInput,inquiryInput,imagePath,mediaSchema,contentBodySchema,contentInput,companyInput,heroYoutubeUrlInput,publishedContentBodySchema} from '../lib/business/validation.ts';
import {readHeroYoutubeUrl,youtubeVideoId} from '../lib/business/youtube.ts';
import {categoryHierarchyError,formatPublicPrice,readShowPublicPrice,resolvePublicPriceVisibility} from '../lib/business/policy.ts';
import {publishedCatalogDomains} from '../lib/catalog-taxonomy.ts';
import {validateCart} from '../lib/cart.ts';
import {redactIdentities} from '../lib/business/identity-redaction.ts';
import {canOpenModule,canonicalModule} from '../lib/business/workspace-access.ts';
import {workspaceModules} from '../lib/business/modules.ts';
import {authenticatorCode,authenticatorStep,base32,verifyAuthenticator} from '../lib/business/totp.ts';
import {accountAvatarUrl,googleAvatarUrl} from '../lib/business/administration-avatar.ts';
import {matchesDirectoryView,resolveDirectoryView} from '../lib/business/administration.ts';
import {applyHomepageSegment, homepageSegmentId, homepageSegmentSchema, preserveHomepageLayout, publicHomepageSegment, readHomepageSegment, readBannerSlides, resolvedHomepageSectionOrder} from '../lib/business/homepage-segments.ts';

test('image carousels preserve legacy images and explicitly clear or reorder their slides', () => {
  const legacy = { image: '/api/media/old-image', imageAlt: 'Old image' };
  assert.deepEqual(readBannerSlides(legacy), [{ id: 'legacy-banner', image: legacy.image, alt: legacy.imageAlt }]);
  assert.deepEqual(readBannerSlides({ ...legacy, slides: [] }), []);
  const slides = [{ id: 'second', image: '/api/media/two', alt: 'Second' }, { id: 'first', image: '/api/media/one', alt: 'First' }];
  const parsed = homepageSegmentSchema('future').parse({ futureTheme: { slides } });
  assert.deepEqual(readBannerSlides(parsed.futureTheme), slides);
  assert.equal(parsed.futureTheme.heading, '');
  assert.equal(parsed.futureTheme.body, '');
  assert(!homepageSegmentSchema('future').safeParse({ futureTheme: { slides: [slides[0], slides[0]] } }).success);
  const maximum = Array.from({ length: 20 }, (_, i) => ({ ...slides[0], id: `slide-${i}` }));
  assert(homepageSegmentSchema('future').safeParse({ futureTheme: { slides: maximum } }).success);
  assert(!homepageSegmentSchema('future').safeParse({ futureTheme: { slides: [...maximum, { ...slides[0], id: 'slide-21' }] } }).success);
  assert(!homepageSegmentSchema('future').safeParse({ futureTheme: { slides: [{ id: 'unsafe', image: 'https://other.invalid/image.jpg', alt: '' }] } }).success);
});

test('publishing an image carousel omits empty upload slots, old copy and obsolete images', () => {
  const image = { id: 'image-one', image: '/api/media/one', alt: 'Banner image' };
  const content = { heading: 'Old heading', body: 'Old text', cta: { label: 'Old button', href: '/contact' }, image: '/api/media/old-image', slides: [image, { id: 'empty-slot', image: null, alt: '' }] };
  const projected = publicHomepageSegment('future', { futureTheme: content });
  assert.deepEqual(projected.futureTheme.slides, [image]);
  assert.equal(projected.futureTheme.heading, '');
  assert.equal(projected.futureTheme.body, '');
  assert.equal(projected.futureTheme.cta, undefined);
  assert.equal(projected.futureTheme.image, null);
  assert.equal(content.slides.length, 2);
  const additional = publicHomepageSegment('banner-extra', { banner: { ...content, visible: true } });
  assert.deepEqual(additional.banner.slides, [image]);
  assert.equal(additional.banner.visible, true);
});

test('banner destinations validate safely and survive draft edits and publication', () => {
  const slide = { id: 'linked-banner', image: '/api/media/one', alt: 'Browse our products' };
  for (const href of ['/products?category=lighting#catalog', 'https://example.com/offers']) {
    const data = homepageSegmentSchema('future').parse({ futureTheme: { slides: [{ ...slide, href }] } });
    const body = applyHomepageSegment(contentBodySchema.parse({}), 'future', data);
    assert.equal(readBannerSlides(readHomepageSegment(body, 'future').futureTheme)[0].href, href);
    assert.equal(publicHomepageSegment('future', data).futureTheme.slides[0].href, href);
    const extra = homepageSegmentSchema('banner-linked').parse({ banner: { slides: [{ ...slide, href }], visible: true } });
    assert.equal(publicHomepageSegment('banner-linked', extra).banner.slides[0].href, href);
  }
  for (const href of ['javascript:alert(1)', 'data:text/html,unsafe', '//external.invalid', 'http://example.com', 'https://user:password@example.com', '/\\external.invalid', '/bad path', '']) {
    assert(!homepageSegmentSchema('future').safeParse({ futureTheme: { slides: [{ ...slide, href }] } }).success, href);
  }
  assert(homepageSegmentSchema('future').safeParse({ futureTheme: { slides: [slide] } }).success, 'Old banners without links remain valid');
});

test('homepage banners publish independently and keep their image when copy changes', () => {
  const banner = { heading: 'First banner', body: 'Description', image: '/api/media/banner-image', imageAlt: 'Banner image', visible: true };
  const first = 'banner-first', second = 'banner-second';
  const live = contentBodySchema.parse({ homepage: { headline: 'Live hero', futureTheme: { heading: 'Legacy heading', body: 'Legacy body' } } });
  const withFirst = applyHomepageSegment(live, first, homepageSegmentSchema(first).parse({ banner }));
  const withSecond = applyHomepageSegment(withFirst, second, { banner: { ...banner, heading: 'Second banner', visible: false } });
  const changed = applyHomepageSegment(withSecond, first, { banner: { ...readHomepageSegment(withSecond, first).banner, heading: 'Updated heading' } });
  assert.equal(readHomepageSegment(changed, first).banner.image, banner.image);
  assert.deepEqual(readHomepageSegment(changed, second), readHomepageSegment(withSecond, second));
  assert.deepEqual(readHomepageSegment(changed, 'future'), readHomepageSegment(live, 'future'));
  assert.equal(changed.homepage.headline, 'Live hero');
  assert.equal(changed.homepage.banners.length, 2);
  assert.deepEqual(changed.homepage.banners.map(banner => banner.id), [first, second]);
  const removedImage = applyHomepageSegment(changed, 'future', { futureTheme: { heading: '', body: '', image: null } });
  assert.deepEqual(readHomepageSegment(removedImage, 'future').futureTheme, { heading: '', body: '', image: null });
});

test('banners can move between built-in sections while missing drafts leave no placeholder', () => {
  const id = 'banner-promotion';
  const fields = { sectionOrder: ['catalogs', id, 'services', 'future'], banners: [{ id, content: { heading: 'Promotion', body: '', visible: true } }] };
  const order = resolvedHomepageSectionOrder(fields);
  assert.equal(order.indexOf(id), order.indexOf('catalogs') + 1);
  assert.equal(order.indexOf('services'), order.indexOf(id) + 1);
  assert.equal(new Set(order).size, order.length);
  assert(!resolvedHomepageSectionOrder({ sectionOrder: fields.sectionOrder }).includes(id));
  const fallback = resolvedHomepageSectionOrder({ banners: fields.banners });
  assert.equal(fallback.indexOf(id), fallback.indexOf('future') + 1);
  assert.equal(contentBodySchema.safeParse({ homepage: { sectionOrder: [id, id] } }).success, false);
});

test('banner segments reject unsafe images, links, duplicate identities and unrelated fields', () => {
  const id = 'banner-promotion', banner = { heading: 'Promotion', body: '', visible: true };
  const schema = homepageSegmentSchema(id);
  assert(schema.safeParse({ banner }).success);
  assert(schema.safeParse({ banner: { ...banner, heading: '', image: '/api/media/published-image' } }).success);
  for (const image of ['https://external.invalid/banner.jpg', '/images/../secret.jpg']) assert(!schema.safeParse({ banner: { ...banner, image } }).success);
  assert(!schema.safeParse({ banner: { ...banner, cta: { label: 'Open', href: 'javascript:alert(1)' } } }).success);
  assert(!schema.safeParse({ banner, headline: 'Unexpected hero edit' }).success);
  assert(!schema.safeParse({ banner: { heading: '', body: '', visible: true } }).success);
  assert(!homepageSegmentId.safeParse('banner-../other').success);
  assert(!contentBodySchema.safeParse({ homepage: { banners: [{ id, content: banner }, { id, content: banner }] } }).success);
});

test('homepage segment publishing overlays only that segment on legacy live content', () => {
  const live = contentBodySchema.parse({
    heroImage: '/images/hero.webp',
    homepage: {
      headline: 'Live hero', footerTagline: 'Live footer',
      sections: { spaces: { heading: 'Live spaces' }, catalogs: { heading: 'Live catalogs' } },
      spaces: [{ id: 'kitchen', title: 'Kitchen', description: '', href: '/products', published: true, visible: true, sortOrder: 0 }],
    },
  });
  const draft = contentBodySchema.parse({
    homepage: { headline: 'Private hero', sections: { spaces: { visible: false }, catalogs: { heading: 'Private catalogs' } }, spaces: [] },
  });
  const spaces = homepageSegmentSchema('spaces').parse(readHomepageSegment(draft, 'spaces'));
  const published = applyHomepageSegment(live, 'spaces', spaces);
  assert.deepEqual(readHomepageSegment(published, 'spaces'), { setting: { visible: false }, spaces: [] });
  for (const id of ['catalogs', 'hero', 'footer', 'order']) {
    assert.deepEqual(readHomepageSegment(published, id), readHomepageSegment(live, id));
  }
  assert.equal(homepageSegmentSchema('spaces').safeParse({ ...spaces, headline: 'Private hero' }).success, false);
  assert.equal(homepageSegmentSchema('catalogs').safeParse(spaces).success, false);
  assert.deepEqual(applyHomepageSegment(published, 'order', { sectionOrder: ['catalogs', 'spaces'] }).homepage.sections, published.homepage.sections);
});

test('publishing legacy homepage copy leaves its public layout separate from its saved draft', () => {
  const legacyPublic = contentBodySchema.parse({ homepage: { headline: 'Live hero' }, heroImage: '/images/live.webp' });
  const legacyDraft = contentBodySchema.parse({ homepage: { headline: 'Draft hero' }, heroImage: '/images/draft.webp' });
  const edit = contentBodySchema.parse({ copy: { intro: 'New copy' }, homepage: { headline: 'Unintended layout' } });
  assert.deepEqual(preserveHomepageLayout(edit, legacyDraft), { ...legacyDraft, copy: edit.copy });
  assert.deepEqual(preserveHomepageLayout(edit, legacyPublic), { ...legacyPublic, copy: edit.copy });
});

test('publishing Shop by space keeps draft cards out of the public projection', () => {
  const card = { id: 'kitchen', title: 'Kitchen', description: '', href: '/products', visible: true, sortOrder: 0 };
  const live = { ...card, published: true };
  const draft = { ...card, id: 'bedroom', published: false };
  const segment = { setting: { heading: 'Spaces' }, spaces: [live, draft] };
  assert.deepEqual(publicHomepageSegment('spaces', segment), { setting: segment.setting, spaces: [live] });
  assert.deepEqual(segment.spaces, [live, draft]);
  assert.deepEqual(publicHomepageSegment('spaces', { spaces: [] }), { spaces: [] });
});
test('authenticator rotation follows RFC 6238 SHA-1 vectors and Base32 encoding',()=>{assert.equal(base32(Buffer.from('foo')),'MZXW6');assert.equal(authenticatorCode('12345678901234567890',59000),'287082');assert.equal(authenticatorCode('12345678901234567890',1111111109000),'081804');assert.equal(verifyAuthenticator('12345678901234567890','287082',59000),true);assert.equal(verifyAuthenticator('12345678901234567890','287082',89000),true);assert.equal(verifyAuthenticator('12345678901234567890','287082',120000),false);assert.equal(verifyAuthenticator('12345678901234567890','28708a',59000),false);});
const staff={id:'test-only',active:true,root:false,customerOnly:false,roles:['TEST ONLY'],allowed:['products.view'],denied:[]};
test('homepage video settings normalize YouTube links, allow clearing, and reject other destinations',()=>{
  const id='M7lc1UVf-VE', canonical=`https://www.youtube.com/watch?v=${id}`;
  for(const value of [canonical,`youtu.be/${id}?si=share`,`https://youtube.com/embed/${id}`,`https://m.youtube.com/shorts/${id}`]){
    assert.equal(youtubeVideoId(value),id);
    assert.equal(heroYoutubeUrlInput.parse(value),canonical);
  }
  for(const value of ['', '   ', null])assert.equal(heroYoutubeUrlInput.parse(value),null);
  const oldBranding={document:'/branding/company.png'};
  assert.equal(readHeroYoutubeUrl(oldBranding),null);
  assert.equal(readHeroYoutubeUrl({...oldBranding,heroYoutubeUrl:canonical}),canonical);
  assert.equal(readHeroYoutubeUrl({...oldBranding,heroYoutubeUrl:null}),null);
  assert.equal(readHeroYoutubeUrl({...oldBranding,heroYoutubeUrl:'https://example.com/video'}),null);
  for(const value of [`https://youtube.com.example/watch?v=${id}`,`https://youtube.com@other.example/watch?v=${id}`,`https://youtu.be/${id}/other`,`https://youtube.com/watch?v=${id}&v=other`,`https://youtube.com/embed/invalid`,'javascript:alert(1)']){
    assert.equal(youtubeVideoId(value),null);
    assert.equal(heroYoutubeUrlInput.safeParse(value).success,false);
  }
});
test('homepage and office drafts validate their visual fields and tolerate a broken published video',()=>{
  const homepage={
    headline:'Design for your home', subtitle:'Lighting and controls',
    primaryCta:{label:'Explore',href:'/products?category=lighting'},
    secondaryCta:{label:'Ask',href:'https://example.com/contact'},
    heroYoutubeUrl:'youtu.be/M7lc1UVf-VE', footerCopyright:'© AIA', footerAddressSummary:'Visit our showroom',
  };
  const home={
    slug:'home',kind:'PAGE',revision:0,title:{en:'Home',bn:''},
    body:{en:{homepage,heroImage:'/images/hero.webp'},bn:{}},
    seo:{en:{title:'Home',description:''},bn:{title:'',description:''}},
  };
  const published=contentInput.parse(home);
  assert.equal(published.body.en.homepage.heroYoutubeUrl,'https://www.youtube.com/watch?v=M7lc1UVf-VE');
  for(const href of ['//example.com','/\\example.com','javascript:alert(1)','https://user@example.com/','http://example.com/']){
    const input={...home,body:{...home.body,en:{...home.body.en,homepage:{...homepage,primaryCta:{label:'Explore',href}}}}};
    assert.equal(contentInput.safeParse(input).success,false);
  }
  const badVideo={...home.body.en,homepage:{...homepage,heroYoutubeUrl:'https://example.com/video'}};
  assert.equal(contentInput.safeParse({...home,body:{...home.body,en:badVideo}}).success,false);
  const recovered=publishedContentBodySchema.parse(badVideo);
  assert.equal(recovered.homepage.heroYoutubeUrl,null);
  assert.equal(recovered.homepage.headline,homepage.headline);
  assert.equal(recovered.heroImage,home.body.en.heroImage);
  assert.equal(contentInput.safeParse({...home,slug:'about'}).success,false);

  const officeLocation={address:'Dhaka',phone:'+8801700000000',whatsapp:'+8801700000000',email:'office@example.com',coordinates:{latitude:23.81,longitude:90.41}};
  const contact={...home,slug:'contact',body:{en:{officeLocation},bn:{}}};
  assert.deepEqual(contentInput.parse(contact).body.en.officeLocation,officeLocation);
  assert.equal(contentInput.safeParse({...contact,slug:'home'}).success,false);
  assert.equal(contentInput.safeParse({...contact,body:{...contact.body,en:{officeLocation:{...officeLocation,coordinates:{latitude:100,longitude:90}}}}}).success,false);
  assert.equal(contentInput.safeParse({...contact,body:{...contact.body,en:{officeLocation:{...officeLocation,extra:true}}}}).success,false);
});
test('four tiers cap legacy scope grants and require MFA for both administrator roles',()=>{
 assert.equal(primaryRole(['CUSTOMER','STAFF','ADMIN']),'ADMIN');
 assert.deepEqual(['SUPER_ADMIN','ADMIN','STAFF','CUSTOMER'].map(requiresMfa),[true,true,false,false]);
 const actualStaff={...staff,kind:'STAFF'};
 for(const scope of ['sales.view','requests.view'])assert.equal(hasAccess(actualStaff,scope),true);
 for(const scope of ['sales.update','email.view','email.issue','products.view','users.view','company.view'])assert.equal(hasAccess(actualStaff,scope),false);
 for(const moduleId of ['orders','requests','profile'])assert.equal(canOpenModule(actualStaff,moduleId),true);
 for(const moduleId of ['dashboard','users','products','email','templates','dispatch','settings'])assert.equal(canOpenModule(actualStaff,moduleId),false);
 assert.equal(canOpenModule({...actualStaff,customerOnly:true},'profile'),false);
});
test('only Super Admin can assign Admin and no operator can modify a protected root',()=>{
 assert.equal(canManageUser('ADMIN','CUSTOMER','STAFF'),true);
 assert.equal(canManageUser('ADMIN','CUSTOMER','CUSTOMER'),false);
 assert.equal(canManageUser('ADMIN','STAFF','CUSTOMER'),true);
 assert.equal(canManageUser('ADMIN','STAFF','STAFF'),true);
 for(const target of ['ADMIN','SUPER_ADMIN'])assert.equal(canManageUser('ADMIN',target,'CUSTOMER'),false);
 assert.equal(canManageUser('ADMIN','CUSTOMER','ADMIN'),false);
 assert.equal(canManageUser('SUPER_ADMIN','CUSTOMER','ADMIN'),true);
 assert.equal(canManageUser('SUPER_ADMIN','SUPER_ADMIN','CUSTOMER'),false);
 assert.equal(canManageUser('SUPER_ADMIN','STAFF','STAFF',true),false);
 assert.equal(canManageUser('SUPER_ADMIN','ADMIN','SUPER_ADMIN'),false);
});
test('step-up identifies the matched authenticator time step so it can be consumed once',()=>{
 const secret='12345678901234567890';
 assert.equal(authenticatorStep(secret,'287082',59000),1n);
 assert.equal(authenticatorStep(secret,'287082',89000),1n);
 assert.equal(authenticatorStep(secret,'287082',120000),null);
});
test('directory views honor explicit tab selection and include every user tier on All Users',()=>{
 assert.equal(resolveDirectoryView(undefined,false),'all');
 assert.equal(resolveDirectoryView(undefined,true),'team');
 assert.equal(resolveDirectoryView('all',true),'all');
 assert.equal(resolveDirectoryView('customers',true),'customers');
 assert.equal(resolveDirectoryView('disabled',true),'disabled');
 const roster=[
  {id:'sa',role:'SUPER_ADMIN',disabledAt:null},
  {id:'ad',role:'ADMIN',disabledAt:null},
  {id:'st',role:'STAFF',disabledAt:'2026-12-09T00:00:00Z'},
  {id:'cu',role:'CUSTOMER',disabledAt:null},
 ];
 assert.deepEqual(roster.filter(u=>matchesDirectoryView(u,'team')).map(u=>u.id),['sa','ad','st']);
 assert.deepEqual(roster.filter(u=>matchesDirectoryView(u,'all')).map(u=>u.id),['sa','ad','st','cu']);
 assert.deepEqual(roster.filter(u=>matchesDirectoryView(u,'customers')).map(u=>u.id),['cu']);
 assert.deepEqual(roster.filter(u=>matchesDirectoryView(u,'disabled')).map(u=>u.id),['st']);
});
test('avatars only accept ordinary HTTPS URLs on Google profile image hosts or uploaded /api/media IDs',()=>{
 const url='https://lh3.googleusercontent.com/profile=test';
 assert.equal(googleAvatarUrl(url),url);
 assert.equal(accountAvatarUrl(url),url);
 assert.equal(accountAvatarUrl('/api/media/cm9avatar_asset-1'),'/api/media/cm9avatar_asset-1');
 for(const input of [null,'https://lh3.googleusercontent.com.example.test/x','http://lh3.googleusercontent.com/x',
   'https://user@lh3.googleusercontent.com/x','https://lh3.googleusercontent.com:1234/x','data:image/png;base64,xxx']){
  assert.equal(googleAvatarUrl(input),null);
  assert.equal(accountAvatarUrl(input),null);
 }
 for(const badPath of ['/api/media/','/api/media/../secret','/api/media/a/b','/api/media/a?x=1','https://example.com/a.webp']){
  assert.equal(accountAvatarUrl(badPath),null);
 }
});
test('phone identifiers normalize local and international input to one identity',()=>{
 for(const input of ['01700 123456','+880 (1700) 123456','008801700123456','8801700123456','019-1234-5678']){
  assert.equal(normalizePhone(input),input.includes('19')?'+8801912345678':'+8801700123456');
 }
 assert.equal(normalizePhone('+1 415 555 0199'),'+14155550199');
 for(const invalid of ['01012345678','01112345678','01212345678','+8801212345678','01700123456 ext 12','123','user@example.com','+123+45678901']){
  assert.equal(normalizePhone(invalid),null,invalid);
 }
});
test('registration identity and strong-password validation enforce format and identity separation',()=>{
 const cleanName=validateFullName('  Tariqul   Islam  ');
 assert.equal(cleanName.ok,true);
 if(cleanName.ok)assert.equal(cleanName.value,'Tariqul Islam');
 assert.equal(validateFullName('A').ok,false);
 assert.equal(validateFullName('A'.repeat(FULL_NAME_MAX+1)).ok,false);
 assert.equal(validateFullName('<script>alert(1)</script>').ok,false);
 assert.equal(validateFullName('Name\u0000Test').ok,false);

 assert.deepEqual(validateOptionalEmail(''),{ok:true,value:undefined});
 assert.deepEqual(validateOptionalEmail('  User@Example.COM '),{ok:true,value:'user@example.com'});
 assert.equal(validateOptionalEmail('not-an-email').ok,false);
 assert.equal(validateOptionalEmail('bad@phone.aia.invalid').ok,false);
 assert.equal(validateOptionalEmail(`${'a'.repeat(EMAIL_MAX)}@example.com`).ok,false);

 assert.equal(validateStrongPassword('Short1!').ok,false);
 assert.equal(validateStrongPassword('lowercase1!').ok,false);
 assert.equal(validateStrongPassword('UPPERCASE1!').ok,false);
 assert.equal(validateStrongPassword('NoNumbers!!').ok,false);
 assert.equal(validateStrongPassword('NoSpecial123').ok,false);
 assert.equal(validateStrongPassword(`${'Aa1!'.repeat(18)}x`).ok,false);
 assert.equal(PASSWORD_MAX,72);
 assert.equal(validateStrongPassword('StrongPass1!').ok,true);
 assert.equal(passwordMatchesIdentity('Tariqul Islam',{name:'Tariqul Islam',phone:'01712345678',email:'tariqul@example.com'}),true);
 assert.equal(passwordMatchesIdentity('TARIQUL@EXAMPLE.COM',{name:'Tariqul Islam',phone:'01712345678',email:'tariqul@example.com'}),true);
 assert.equal(passwordMatchesIdentity('StrongPass1!',{name:'Tariqul Islam',phone:'01712345678',email:'tariqul@example.com'}),false);
 assert.equal(evaluatePasswordStrength('StrongPass1!').label,'Strong');
 assert.equal(evaluatePasswordStrength('weak').label,'Weak');
});
test('premium module routes enforce effective permissions, canonical aliases and Root-only areas',()=>{
 assert.equal(canOpenModule(staff,'products'),true);
 for(const id of ['users','roles','requests','settings','root-admin','audit-logs','unknown'])assert.equal(canOpenModule(staff,id),false);
 assert.equal(canOpenModule({...staff,denied:['products.view']},'products'),false);
 assert.equal(canOpenModule({...staff,customerOnly:true},'dashboard'),false);
 for(const item of workspaceModules)assert.equal(canOpenModule({...staff,root:true},item.id),true,item.id);
 assert.equal(canonicalModule('home'),'homepage');assert.equal(canonicalModule('company'),'settings');assert.equal(canonicalModule('access'),'users');
});
test('sales documents hub grants only the commercial tabs an actor can view',()=>{
 const quoteOnly={...staff,allowed:['quotations.view']};
 const docsOnly={...staff,allowed:['documents.view']};
 assert.equal(canOpenModule(quoteOnly,'sales-documents'),true);
 assert.equal(canOpenModule(quoteOnly,'quotation-register'),true);
 assert.equal(canOpenModule(quoteOnly,'sales-memos'),false);
 assert.equal(canOpenModule(docsOnly,'sales-documents'),true);
 assert.equal(canOpenModule(docsOnly,'quotation-register'),false);
 assert.equal(canOpenModule(docsOnly,'invoices'),true);
 assert.equal(canOpenModule(staff,'sales-documents'),false);
});
test('server access rejects anonymous, inactive, customer-only and unknown permissions',()=>{
 assert.equal(hasAccess(null,'products.view'),false);
 assert.equal(hasAccess({...staff,active:false},'products.view'),false);
 assert.equal(hasAccess({...staff,customerOnly:true},'products.view'),false);
 assert.equal(hasAccess({...staff,root:true},'products.unrecognized'),false);
 assert.equal(hasAccess(staff,'products.view'),true);
 assert.equal(hasAccess(staff,'users.manage'),false);
});
test('per-user deny beats role and user allow while Root retains known permissions',()=>{
 const scopes=effectiveScopes(['products.view','products.publish'],[{scope:'products.publish',effect:'DENY'},{scope:'products.publish',effect:'ALLOW'},{scope:'products.update',effect:'ALLOW'}]);
 assert.equal(hasAccess({...staff,...scopes},'products.publish'),false);
 assert.equal(hasAccess({...staff,...scopes},'products.update'),true);
 assert.equal(hasAccess({...staff,...scopes,root:true},'products.publish'),true);
});
test('published product DTO refuses private financial fields',()=>{
 const product={slug:'test-only',category:'test',name:{en:'TEST ONLY',bn:''},description:{en:'',bn:''},illustration:'linear',images:[],specifications:[],status:'published',contentKind:'verified-product'};
 assert.equal(productPublicSchema.safeParse(product).success,true);
 for(const key of ['unitPrice','privatePrice','cost','supplier'])assert.equal(productPublicSchema.safeParse({...product,[key]:'123'}).success,false);
});
test('CMS image paths exclude external, traversal and executable content',()=>{
 const alt={en:'Cover',bn:''};
 for(const path of ['/images/test-only.webp','/branding/legacy-logo.png','/api/media/cm9sample_asset-1']){
  assert.equal(imagePath.safeParse(path).success,true);
  assert.equal(mediaSchema.safeParse({src:path,alt,kind:'verified'}).success,true);
 }
 for(const path of ['https://example.test/a.png','http://example.test/a.png','//example.test/a.png','/images/../secret','javascript:alert(1)','/images/a.svg?script=1','/api/media/asset/nested','/api/media/asset?external=1']){
  assert.equal(imagePath.safeParse(path).success,false);
  assert.equal(mediaSchema.safeParse({src:path,alt,kind:'verified'}).success,false);
  assert.equal(contentBodySchema.safeParse({heroImage:path}).success,false);
  assert.equal(contentBodySchema.safeParse({leadership:{name:'Leader',designation:'Director',biography:'Biography',photo:path}}).success,false);
 }
});
const inquiry={idempotencyKey:'54cf57f5-a9f2-487d-9bf6-2128cf9ea86d',kind:'CONSULTATION',name:'TEST ONLY',email:'test@example.invalid',phone:'+8801700000000',address:'',requirements:'TEST ONLY',preferredCommunication:'phone',items:[],consent:true};
test('inquiries require consent, valid contact, bounded quantities, unique product slugs and stable UUID key',()=>{
 assert.equal(inquiryInput.safeParse(inquiry).success,true);
 for(const update of [
  {consent:false},
  {phone:'abc'},
  {idempotencyKey:'duplicate-key'},
  {items:[{slug:'test',quantity:100}]},
  {items:[{slug:'dup-item',quantity:50},{slug:'dup-item',quantity:50}]},
  {website:'bot'},
 ])assert.equal(inquiryInput.safeParse({...inquiry,...update}).success,false);
 assert.equal(inquiryInput.safeParse({...inquiry,email:'',preferredCommunication:'email'}).success,false);
 assert.equal(inquiryInput.safeParse({...inquiry,serviceSlugs:['service-one','service-two']}).success,true);
});
test('cart supports newly published CMS slugs and rejects malformed identifiers',()=>{
 assert.deepEqual(validateCart([{id:'new-cms-product',quantity:2},{id:'../private',quantity:1},{id:'test',quantity:0}]),[{id:'new-cms-product',quantity:2}]);
});
test('private identities are redacted recursively and case-insensitively without regex overmatching',()=>{
 const result=redactIdentities({guest:{email:'PRIVATE+ROOT@example.invalid'},notes:'Contact private+root@example.invalid',unrelated:'privateXroot@example.invalid'},['private+root@example.invalid']);
 assert.equal(result.guest.email,'[protected identity]');assert.equal(result.notes,'Contact [protected identity]');assert.equal(result.unrelated,'privateXroot@example.invalid');
});
test('CMS accepts bilingual CEO content but refuses unknown body structures',()=>{
 const page={slug:'about',kind:'PAGE',revision:0,title:{en:'TEST ONLY',bn:''},body:{en:{copy:{aboutTitle:'TEST ONLY'},leadership:{name:'TEST ONLY',designation:'CEO',biography:'TEST ONLY'}},bn:{copy:{}}},seo:{en:{title:'',description:''},bn:{title:'',description:''}}};
 assert.equal(contentInput.safeParse(page).success,true);
 assert.equal(contentInput.safeParse({...page,body:{...page.body,en:{copy:{},script:'<script>'}}}).success,false);
 assert.equal(companyInput.safeParse({revision:0,name:'TEST ONLY',address:{en:'',bn:''},phone:'',email:'test@example.invalid',whatsapp:'',logo:'/images/test-only.webp',socialLinks:{facebookUrl:null,instagramUrl:null,youtubeUrl:null,linkedinUrl:null}}).success,true);
});


test('native and portable Argon2id verify the same stored credentials', () => {
  const moduleUrl = new URL('../lib/server/auth-password.ts', import.meta.url).href;
  const child = `
    import crypto from 'node:crypto';
    import {syncBuiltinESMExports} from 'node:module';
    import assert from 'node:assert/strict';
    const [moduleUrl, engine, otherHash] = process.argv.slice(1);
    if (engine === 'portable') {
      crypto.argon2 = undefined;
      syncBuiltinESMExports();
    }
    const {hashPassword, verifyPassword} = await import(moduleUrl);
    const password = 'deterministic unit test input 🧪';
    if (otherHash) {
      assert.equal(await verifyPassword({hash:otherHash,password}), true);
      assert.equal(await verifyPassword({hash:otherHash,password:'different test input'}), false);
    }
    assert.equal(await verifyPassword({hash:'argon2id:v1:invalid',password}), false);
    process.stdout.write(await hashPassword(password));
  `;
  const run = (engine, previous) => execFileSync(process.execPath, [
    '--conditions=react-server', '--input-type=module', '--eval', child, moduleUrl, engine, previous,
  ], {encoding:'utf8', timeout: 10000});
  const nativeHash = run('native', '');
  assert.match(nativeHash, /^argon2id:v1:[a-f0-9]{32}:[a-f0-9]{64}$/);
  const portableHash = run('portable', nativeHash);
  run('native', portableHash);
});

test('public price visibility resolves global switch and per-product overrides accurately', () => {
  assert.equal(readShowPublicPrice(null), false);
  assert.equal(readShowPublicPrice({}), false);
  assert.equal(readShowPublicPrice({ showPublicPrice: 'true' }), false);
  assert.equal(readShowPublicPrice({ showPublicPrice: true }), true);
  assert.equal(resolvePublicPriceVisibility(false), false);
  assert.equal(resolvePublicPriceVisibility(false, 'inherit'), false);
  assert.equal(resolvePublicPriceVisibility(false, 'show'), true);
  assert.equal(resolvePublicPriceVisibility(false, 'hide'), false);
  assert.equal(resolvePublicPriceVisibility(true), false);
  assert.equal(resolvePublicPriceVisibility(true, 'inherit'), false);
  assert.equal(resolvePublicPriceVisibility(true, 'show'), true);
  assert.equal(resolvePublicPriceVisibility(true, 'hide'), false);
  assert.equal(formatPublicPrice('', 'BDT'), '');
  assert.equal(formatPublicPrice('98999999999999.01','BDT'),'BDT 98,999,999,999,999.01');
  assert.equal(formatPublicPrice('12500', 'BDT'), 'BDT 12,500');
  assert.equal(formatPublicPrice('12500.5', 'BDT'), 'BDT 12,500.50');
  assert.equal(priceVisibilitySettingsInput.safeParse({ showPublicPrice: true, expected: false }).success, true);
  assert.equal(priceVisibilitySettingsInput.safeParse({ showPublicPrice: true }).success, false);
  assert.equal(priceVisibilitySettingsInput.safeParse({ showPublicPrice: true, expected: false, extra: 1 }).success, false);
});

test('categoryHierarchyError enforces strict 2-layer parent/sub-category rules', () => {
  assert.equal(categoryHierarchyError({ hasParentId: false, parentFound: false, parentHasParent: false, parentPublished: false, publishing: true, hasActiveChildren: false }), null);
  assert.equal(categoryHierarchyError({ hasParentId: true, parentFound: false, parentHasParent: false, parentPublished: false, publishing: false, hasActiveChildren: false }), 'PARENT_NOT_FOUND');
  assert.equal(categoryHierarchyError({ hasParentId: true, parentFound: true, parentHasParent: true, parentPublished: true, publishing: false, hasActiveChildren: false }), 'CATEGORY_MAX_TWO_LAYERS');
  assert.equal(categoryHierarchyError({ hasParentId: true, parentFound: true, parentHasParent: false, parentPublished: true, publishing: false, hasActiveChildren: true }), 'CATEGORY_HAS_CHILDREN');
  assert.equal(categoryHierarchyError({ hasParentId: true, parentFound: true, parentHasParent: false, parentPublished: false, publishing: true, hasActiveChildren: false }), 'PUBLISH_PARENT_CATEGORY_FIRST');
  assert.equal(categoryHierarchyError({ hasParentId: true, parentFound: true, parentHasParent: false, parentPublished: true, publishing: true, hasActiveChildren: false }), null);
});

test('productPublicSchema defaults availabilityStatus and priceVisibility while rejecting private pricing', () => {
  const base = {
    slug: 'linear-pendant-1200',
    category: 'architectural-recessed',
    name: { en: 'Linear Pendant 1200', bn: '' },
    description: { en: 'Architectural LED luminaire', bn: '' },
    illustration: 'linear',
    images: [],
    specifications: [{ label: { en: 'Wattage', bn: '' }, value: { en: '36W', bn: '' } }],
    status: 'published',
    contentKind: 'verified-product',
  };
  const parsed = productPublicSchema.parse(base);
  assert.equal(parsed.availabilityStatus, 'in-stock');
  assert.equal(parsed.priceVisibility, 'hide');
  assert.equal(productPublicSchema.safeParse({ ...base, availabilityStatus: 'pre-order', priceVisibility: 'show' }).success, true);
  assert.equal(productPublicSchema.safeParse({ ...base, availabilityStatus: 'backorder' }).success, false);
  assert.equal(productPublicSchema.safeParse({ ...base, unitPrice: '6500' }).success, false);
});

test('publishedCatalogDomains renders canonical and admin-created 2-layer categories dynamically', () => {
  const domains = publishedCatalogDomains([
    {
      id: 'lighting',
      name: { en: 'Lighting', bn: '' },
      description: { en: '', bn: '' },
      children: [{ id: 'architectural-recessed', name: { en: 'Architectural & Recessed', bn: '' }, description: { en: '', bn: '' } }],
    },
    {
      id: 'spaces',
      name: { en: 'Spaces', bn: '' },
      description: { en: '', bn: '' },
      children: [],
    },
    {
      id: 'custom-solar',
      name: { en: 'Solar Systems', bn: '' },
      description: { en: '', bn: '' },
      children: [{ id: 'solar-inverters', name: { en: 'Hybrid Inverters', bn: '' }, description: { en: '', bn: '' } }],
    },
  ]);
  assert.deepEqual(domains.map((d) => d.id), ['lighting', 'custom-solar']);
  assert.equal(domains[0].children[0].href, '/products?category=architectural-recessed');
  assert.equal(domains[1].children[0].name, 'Hybrid Inverters');
  assert.equal(domains[1].children[0].href, '/products?category=solar-inverters');
});

test('publishedCatalogDomains preserves admin sort order and uses English names', () => {
  const domains = publishedCatalogDomains(
    [
      {
        id: 'security',
        name: { en: 'Security Systems', bn: '' },
        description: { en: '', bn: '' },
        children: [
          { id: 'bullet-outdoor-cameras', name: { en: 'Outdoor Bullet', bn: '' }, description: { en: 'Weatherproof', bn: '' } },
          { id: 'dome-turret-ip-cameras', name: { en: 'Dome IP', bn: '' }, description: { en: '', bn: '' } },
        ],
      },
      {
        id: 'lighting',
        name: { en: 'Lighting', bn: '' },
        description: { en: '', bn: '' },
        children: [],
      },
    ],
  );
  assert.deepEqual(domains.map((d) => d.id), ['security', 'lighting']);
  assert.equal(domains[0].name, 'Security Systems');
  assert.deepEqual(domains[0].children.map((c) => c.id), ['bullet-outdoor-cameras', 'dome-turret-ip-cameras']);
  assert.equal(domains[0].children[0].name, 'Outdoor Bullet');
  assert.equal(domains[0].children[1].name, 'Dome IP');
});

test('public request prices use exact decimals and omit absent or invalid prices', async () => {
  const {publicLinePrice}=await import('../lib/business/public-pricing.ts');
  assert.equal(publicLinePrice(undefined,2),undefined);
  assert.equal(publicLinePrice({amount:'private',currency:'BDT'},2),undefined);
  assert.equal(publicLinePrice({amount:'10',currency:'BDT'},100),undefined);
  assert.deepEqual(publicLinePrice({amount:'100.05',currency:'BDT'},3),{unitPrice:'100.05',lineTotal:'300.15',currency:'BDT'});
  assert.deepEqual(publicLinePrice({amount:'0',currency:'BDT'},1),{unitPrice:'0.00',lineTotal:'0.00',currency:'BDT'});
});

test('product text limits are enforced server-side for both languages', () => {
  const product={slug:'lamp',category:'lighting',name:{en:'Lamp',bn:''},description:{en:'',bn:''},illustration:'linear',images:[],specifications:[],status:'draft',contentKind:'verified-product'};
  assert.equal(productPublicSchema.safeParse(product).success,true);
  assert.equal(productPublicSchema.safeParse({...product,name:{en:'',bn:''}}).success,false);
  for(const [key,max] of [['name',160],['description',3000]])for(const lang of ['en','bn']){
    assert.equal(productPublicSchema.safeParse({...product,[key]:{...product[key],[lang]:'x'.repeat(max)}}).success,true);
    assert.equal(productPublicSchema.safeParse({...product,[key]:{...product[key],[lang]:'x'.repeat(max+1)}}).success,false);
  }
  assert.equal(productPublicSchema.safeParse({...product,specifications:[{label:{en:'x'.repeat(121),bn:''},value:{en:'',bn:''}}]}).success,false);
  assert.equal(productPublicSchema.safeParse({...product,publicPrice:{amount:'5000',currency:'BDT'}}).success,false);
});

test('out-of-stock products cannot accept requests, including excessive or duplicate quantities', async()=>{
 const {hasRequestStock,syncAvailabilityWithStock,maxOrderQuantity,parseStockUnits,formatStockUnits}=await import('../lib/business/policy.ts');
 for(const qty of [undefined,null,'0','-1','invalid','Infinity','0.5'])assert.equal(hasRequestStock(qty),false);
 assert.equal(hasRequestStock('8.0000',8),true);
 assert.equal(hasRequestStock('8.0000',9),false);
 assert.equal(hasRequestStock('8',5+5),false);
 assert.equal(hasRequestStock('8',0),false);

 assert.equal(syncAvailabilityWithStock('in-stock',10),'in-stock');
 assert.equal(syncAvailabilityWithStock('in-stock',0),'out-of-stock');
 assert.equal(syncAvailabilityWithStock('in-stock','-2'),'out-of-stock');
 assert.equal(syncAvailabilityWithStock('out-of-stock',0),'out-of-stock');
 assert.equal(syncAvailabilityWithStock('out-of-stock',5),'in-stock');
 assert.equal(syncAvailabilityWithStock('pre-order',0),'pre-order');
 assert.equal(syncAvailabilityWithStock('pre-order',12),'pre-order');

 assert.equal(maxOrderQuantity('in-stock',10),10);
 assert.equal(maxOrderQuantity('in-stock',150),99);
 assert.equal(maxOrderQuantity('in-stock',0.5),0);
 assert.equal(maxOrderQuantity('in-stock',Number.NaN),0);
 assert.equal(maxOrderQuantity('in-stock',0),0);
 assert.equal(maxOrderQuantity('out-of-stock',10),0);
 assert.equal(maxOrderQuantity('pre-order',0),99);
 assert.equal(maxOrderQuantity('in-stock',undefined),99);

 assert.equal(parseStockUnits('0.1')+parseStockUnits('0.2'),parseStockUnits('0.3'));
 assert.equal(formatStockUnits(parseStockUnits('0.1')+parseStockUnits('0.2')),'0.3');
 assert.equal(formatStockUnits(parseStockUnits('10.0000')),'10');
 assert.equal(parseStockUnits('-1'),null);
 assert.equal(parseStockUnits('abc'),null);
});

test('Retired modules cannot appear in navigation or open as a module',()=>{
 const root={id:'unit-root',active:true,root:true,customerOnly:false,roles:[],allowed:[],denied:[]};
 for(const id of ['tasks','email','templates','dispatch']){assert(!canOpenModule(root,id));assert(!workspaceModules.some(module=>module.id===id));}
});
