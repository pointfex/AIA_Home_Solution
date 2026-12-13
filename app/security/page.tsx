import {SecurityView} from "./security-view";
export const metadata={title:"Account security",robots:{index:false,follow:false}};
export default function Page(props:Record<string, never>){
  return <SecurityView {...props}/>;
}
