const googleImages=/^lh\d+\.googleusercontent\.com$/i;

export function googleAvatarUrl(raw:unknown):string|null {
  if(typeof raw!=="string"||raw.length>2048)return null;
  try{
    const url=new URL(raw);
    if(url.protocol!=="https:"||url.port||url.username||url.password||!googleImages.test(url.hostname))return null;
    return url.href;
  }catch{return null;}
}
