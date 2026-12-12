/** Careers CVs are PDF-only and capped at 2 MB. The browser form (components/site/career-application.tsx) mirrors these limits. */
export const RESUME_MAX_BYTES=2*1024*1024;
/** PDF features that run code, launch programs or smuggle files. A CV needs none of them, so they fail closed. */
const ACTIVE_PDF_CONTENT=/\/(?:JavaScript|JS|Launch|EmbeddedFile|RichMedia|XFA|SubmitForm|ImportData)(?![A-Za-z])/;
/** Structural PDF validation. Returns a reason code, or null when the bytes look like a plain document PDF. */
export function pdfRejection(bytes:Uint8Array):string|null{
 const buffer=Buffer.from(bytes);
 if(!buffer.length)return 'RESUME_FILE_REQUIRED';
 if(buffer.length>RESUME_MAX_BYTES)return 'UPLOAD_TOO_LARGE';
 if(buffer.subarray(0,5).toString('latin1')!=='%PDF-')return 'PDF_REQUIRED';
 if(!buffer.subarray(-1024).includes(Buffer.from('%%EOF')))return 'PDF_CORRUPT';
 if(ACTIVE_PDF_CONTENT.test(buffer.toString('latin1')))return 'PDF_ACTIVE_CONTENT_REJECTED';
 return null;
}
