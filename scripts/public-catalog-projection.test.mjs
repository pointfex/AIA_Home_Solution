import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {registerHooks} from 'node:module';
import {fileURLToPath} from 'node:url';
import '@prisma/client';

const root=new URL('../',import.meta.url);
const mocks=new Map([
 ['server-only',''],
 ['next/cache','export const cacheLife=()=>{};export const cacheTag=()=>{};'],
 [new URL('lib/prisma.ts',root).href,'export const prisma=globalThis.__publicCatalog.prisma;'],
 [new URL('lib/server/config.ts',root).href,'export const businessEnabled=()=>true;'],
 [new URL('lib/public-snapshot.ts',root).href,'export const staticSnapshot={navigation:[],reviews:[],trustBadges:[],connected:false,showPublicPrice:false,heroYoutubeId:null,portfolio:[],jobs:[],company:{},categories:[],products:[],services:[],solutionPreviews:[],pages:{}};'],
 [new URL('lib/public-content.ts',root).href,'export const solutionPreviews=[];'],
]);
const hooks=registerHooks({resolve(specifier,context,next){
 let url=specifier;
 if(specifier.startsWith('@/'))url=new URL(specifier.slice(2),root).href;
 else if(specifier.startsWith('.'))url=new URL(specifier,context.parentURL).href;
 if(url.startsWith('file:')&&!/\.[cm]?[jt]sx?$/.test(url)&&existsSync(fileURLToPath(url)+'.ts'))url+='.ts';
 if(mocks.has(url))return {url:'data:text/javascript,'+encodeURIComponent(mocks.get(url)),shortCircuit:true};
 return next(url,context);
}});
const concept={slug:'architectural-lighting',category:'lighting',name:{en:'Architectural lighting',bn:''},description:{en:'A design concept',bn:''},illustration:'linear',images:[],specifications:[],status:'published',contentKind:'concept',priceVisibility:'hide'};
const product={publicData:concept,inventory:{quantity:99},category:{slug:'lighting'},privatePrice:null};
let productQuery;
globalThis.__publicCatalog={prisma:{
 product:{findMany:async args=>{productQuery=args;return [product];}},
 service:{findMany:async()=>[]},
 category:{findMany:async()=>[{id:'lighting',slug:'lighting',parentId:null,translations:[{locale:'en',name:'Lighting',description:'',seo:null}]}]},
 contentEntry:{findMany:async()=>[]},
 companySettings:{findUnique:async()=>null},
}};
let publishedSite;
try{({publishedSite}=await import('../lib/server/published.ts'));}finally{hooks.deregister();}

test('published concept products appear in the connected public catalog without an unset price',async()=>{
 const site=await publishedSite();
 assert.equal(site.connected,true);
 assert.equal(site.products.length,1);
 assert.equal(site.products[0].slug,'architectural-lighting');
 assert.equal(site.products[0].contentKind,'concept');
 assert.equal(site.products[0].availableStock,99);
 assert.equal(site.products[0].publicPrice,undefined);
 assert.equal(productQuery.take,undefined);
});
