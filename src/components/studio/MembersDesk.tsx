"use client";

import { decideSubscription, revokeMember, searchMembers } from "@/app/subscriptions/actions";
import { OrdersDesk, type DeskOrder } from "@/components/studio/OrdersDesk";

/** The order desk, pointed at membership requests instead of recipe orders. */
export function MembersDesk(props: { pending: DeskOrder[]; granted: DeskOrder[] }) {
  return <OrdersDesk {...props} codePrefix="SB" search={searchMembers} decide={decideSubscription} revoke={revokeMember} />;
}
