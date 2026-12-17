export const activityPageSize=10;
export function activityPage<T>(entries:readonly T[],requested:number){
 const pages=Math.max(1,Math.ceil(entries.length/activityPageSize));
 const page=Math.min(pages,Math.max(1,Math.floor(requested)||1));
 const start=(page-1)*activityPageSize;
 return {page,pages,total:entries.length,start,rows:entries.slice(start,start+activityPageSize)};
}
