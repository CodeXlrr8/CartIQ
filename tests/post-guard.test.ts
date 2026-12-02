import { expect, it } from "vitest";
import { selectNotifications, useCartIQStore } from "@/lib/store";
import { createSeedBundle } from "@/lib/seed";

it("simulates just the selected watch and adds its bell link until dismissed", () => {
  const original = useCartIQStore.getState();
  const seed = createSeedBundle(new Date());
  const watch = seed.guardWatches.find(w => w.livePrice === w.paidPrice)!;
  const order = seed.orders.find(o => o.id === watch.orderId)!;
  const sibling = { ...watch, itemIndex: 1 };
  try {
    useCartIQStore.setState({ orders: [{...order, items:[order.items[0], {...order.items[0], name:"Second item"}]}],
      guardWatches:[watch,sibling], readNotificationIds:[] });
    expect(original.simulatePriceDrop(order.id,1)).toBe(1);
    const after = useCartIQStore.getState();
    expect(after.guardWatches[0]).toEqual(watch);
    expect(after.guardWatches[1].livePrice).toBeLessThan(watch.paidPrice);
    const drops = () => selectNotifications(useCartIQStore.getState()).filter(n=>n.kind==="price-drop");
    expect(drops()).toMatchObject([{href:"/post-guard#arbitrage",read:false}]);
    original.dismissGuardWatch(order.id,1);
    expect(drops()).toHaveLength(0);
  } finally {
    useCartIQStore.setState(original,true);
  }
});
