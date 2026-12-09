"use client";

import {useState} from "react";
import type {ActivityPage} from "@/lib/business/administration";
import {useRemote} from "./live-api";
import {AdministrationAvatar} from "./administration-avatar";
import {AdministrationError,AdministrationPagination,RoleBadge} from "./administration-controls";

const dateAndTime=new Intl.DateTimeFormat("en-GB",{dateStyle:"medium",timeStyle:"short",timeZone:"Asia/Dhaka"});
const headings=["Date & Time","Performed By","Action","Target / Details","Status"];

export function ActivityHistory(){
  const [page,setPage]=useState(1);
  const history=useRemote<ActivityPage>(`audit/history?page=${page}`);
  return <section className="a-panel a-panel-pad" aria-label="Activity history">
    {history.error?<AdministrationError retry={history.reload}>Activity history could not be loaded.</AdministrationError>:
      history.loading?<p role="status">Loading activity…</p>:history.data&&<>
        <div className="a-table-wrap">
          <table className="a-table a-table-responsive a-administration-history">
            <caption className="sr-only">Business activity in Bangladesh time</caption>
            <thead><tr>{headings.map(label=><th key={label} scope="col">{label}</th>)}</tr></thead>
            <tbody>{history.data.rows.map(event=><tr key={event.id}>
              <td data-label="Date & Time"><time dateTime={event.date}>{dateAndTime.format(new Date(event.date))}</time></td>
              <td data-label="Performed By"><div className="a-account-identity">
                <AdministrationAvatar person={event.performedBy}/>
                <div className="a-administration-person"><strong>{event.performedBy.displayName}</strong>
                  {event.role&&<RoleBadge role={event.role}/>}
                </div>
              </div></td>
              <td data-label="Action">{event.action}</td>
              <td data-label="Target / Details">{event.targetUser?<div className="a-account-identity">
                <AdministrationAvatar person={event.targetUser}/><span>{event.details}</span>
              </div>:event.details}</td>
              <td data-label="Status"><span className="a-administration-badge" data-state={event.status}>{event.status}</span></td>
            </tr>)}</tbody>
          </table>
          {!history.data.total&&<p role="status">No activity has been recorded yet.</p>}
        </div>
        <AdministrationPagination info={history.data} change={setPage}/>
      </>}
  </section>;
}
