import {SecurityView} from "../security-view";
export const metadata={title:"Set up your authenticator",robots:{index:false,follow:false}};
export default function Page(props:{params:Promise<{lang:string}>}){
  return <SecurityView {...props} step="setup"/>;
}
