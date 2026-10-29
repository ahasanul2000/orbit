import { describe, it, expect, vi } from "vitest";
import { catalogItemInputSchema } from "@/lib/inventory.types";

describe("Inventory Channel Assignment & Validation", () => {
  it("defaults assigned_channels to an empty array (Common Product)", () => {
    const parsed = catalogItemInputSchema.parse({
      name: "Yamaha MT-15",
      price: 520000,
    });
    expect(parsed.assigned_channels).toEqual([]);
  });

  it("preserves specific channel IDs when assigned", () => {
    const channelIds = ["11111111-1111-1111-1111-111111111111", "22222222-2222-2222-2222-222222222222"];
    const parsed = catalogItemInputSchema.parse({
      name: "Foton TM1 Pickup Truck",
      price: 1850000,
      assigned_channels: channelIds,
    });
    expect(parsed.assigned_channels).toEqual(channelIds);
  });

  it("handles non-array or null assigned_channels gracefully by falling back to empty array", () => {
    const parsed = catalogItemInputSchema.parse({
      name: "Common Engine Oil 10W-40",
      price: 850,
      assigned_channels: null,
    });
    expect(parsed.assigned_channels).toEqual([]);
  });
});

describe("Channel-level Item Filtering Logic", () => {
  const commonItem = {
    id: "item-common",
    name: "Genuine Motor Oil",
    assigned_channels: [],
  };

  const bikeItem = {
    id: "item-bike",
    name: "Yamaha R15 V4",
    assigned_channels: ["bike-channel-id"],
  };

  const pickupItem = {
    id: "item-pickup",
    name: "Foton Pickup Double Cabin",
    assigned_channels: ["pickup-channel-id"],
  };

  const multiChannelItem = {
    id: "item-helmet",
    name: "Safety Helmet & Gear",
    assigned_channels: ["bike-channel-id", "pickup-channel-id"],
  };

  const allItems = [commonItem, bikeItem, pickupItem, multiChannelItem];

  function filterItemsForChannel(items: typeof allItems, targetChannelId?: string | null) {
    if (!targetChannelId) return items;
    return items.filter((it) => {
      const assigned = it.assigned_channels;
      if (!assigned || assigned.length === 0) return true;
      return assigned.includes(targetChannelId);
    });
  }

  it("includes common items and channel-specific items when querying for Bike Channel", () => {
    const result = filterItemsForChannel(allItems, "bike-channel-id");
    const ids = result.map((r) => r.id);
    expect(ids).toContain("item-common");
    expect(ids).toContain("item-bike");
    expect(ids).toContain("item-helmet");
    expect(ids).not.toContain("item-pickup"); // Pickup is excluded!
  });

  it("includes common items and pickup-specific items when querying for Pickup Channel", () => {
    const result = filterItemsForChannel(allItems, "pickup-channel-id");
    const ids = result.map((r) => r.id);
    expect(ids).toContain("item-common");
    expect(ids).toContain("item-pickup");
    expect(ids).toContain("item-helmet");
    expect(ids).not.toContain("item-bike"); // Bike is excluded!
  });

  it("returns all items when no channel is specified (e.g. Workspace Owner overview)", () => {
    const result = filterItemsForChannel(allItems, null);
    expect(result.length).toBe(4);
  });
});

