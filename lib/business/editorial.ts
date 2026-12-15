import {z} from 'zod';
import {navigationKeys as navigation} from '../navigation.ts';
const localized=z.object({en:z.string().trim().min(1).max(3000),bn:z.string().max(3000).optional()}).strict().transform(({en})=>({en,bn:''}));
const optionalContext=z.string().trim().max(160).optional().transform(value=>value||undefined);
const reviewPhoto=z.string().max(1000).regex(/^\/(?:api\/media\/[a-zA-Z0-9_-]+|(?:images|branding)\/[a-zA-Z0-9/_.-]+)$/).refine(value=>!value.includes(".."));
export const reviewSchema=z.object({name:z.string().trim().min(2).max(160),context:optionalContext,quote:localized,rating:z.number().int().min(1).max(5),photo:reviewPhoto.optional()}).strict();
export const navigationSchema=z.array(z.object({key:z.enum(navigation),visible:z.boolean(),label:z.object({en:z.string().trim().max(60),bn:z.string().trim().max(60).optional()}).strict().transform(({en})=>({en,bn:''}))}).strict()).length(navigation.length).refine(rows=>new Set(rows.map(r=>r.key)).size===navigation.length&&['home','contact'].every(key=>rows.some(r=>r.key===key&&r.visible)),{message:'Keep every approved page once; Home and Contact must stay visible.'});
