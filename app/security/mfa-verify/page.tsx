import {SecurityView} from "../security-view";
export const metadata={title:"Verify your authenticator",robots:{index:false,follow:false}};
export default function Page(props:Record<string, never>){
  return <SecurityView {...props} step="verify"/>;
}
