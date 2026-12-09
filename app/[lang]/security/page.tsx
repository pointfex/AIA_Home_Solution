import {SecurityView} from "./security-view";
export const metadata={title:"Account security",robots:{index:false,follow:false}};
export default function Page(props:{params:Promise<{lang:string}>}){
  return <SecurityView {...props}/>;
}
