import {
  addDaysToISO,
  addMonthsToISO,
  daysAgoISO,
  daysFromNowISO,
  hoursFromNowISO,
} from "@/lib/dates";
import type { GuardWatch, Order, PriceAlert } from "@/lib/types";

export function generateSeedOrders(anchorDate: Date = new Date()): Order[] {
  const d = (daysAgo: number) => daysAgoISO(daysAgo, anchorDate);

  const orders: Order[] = [
    // 1. Active post-buy price drop + return window closing within ~64h
    {
      id: "ord-sony-xm5",
      store: "Flipkart",
      orderNo: "OD431982041198204100",
      orderDate: d(4),
      items: [
        {
          name: "Sony WH-1000XM5 Wireless ANC Headphones",
          variant: "Black",
          sku: "WH1000XM5-BLK",
          qty: 1,
          unitPrice: 26990,
          productId: "prod-sony-xm5",
          variantId: "xm5-black",
        },
      ],
      total: 26990,
      category: "Electronics",
      returnWindowDays: 7,
      returnDeadline: hoursFromNowISO(64, anchorDate),
      refund: { status: "none", amount: 0 },
      warranty: {
        months: 12,
        serial: "SN-XM5-8841209B",
        startsOn: d(4),
        expiresOn: addMonthsToISO(d(4), 12),
      },
      source: "seed",
      invoiceText:
        "Flipkart Tax Invoice\nOrder ID: OD431982041198204100\nItem: Sony WH-1000XM5 Wireless ANC Headphones (Black)\nSerial: SN-XM5-8841209B\nTotal Paid: ₹26,990\nWarranty: 12 Months Sony India",
    },

    // 2. Return window closing in <=24h (urgent pulsing amber dot)
    {
      id: "ord-nike-rev7",
      store: "Myntra",
      orderNo: "MYN-9928104721",
      orderDate: d(14),
      items: [
        {
          name: "Nike Revolution 7 Running Shoes",
          variant: "UK 8",
          sku: "NK-REV7-UK8",
          qty: 1,
          unitPrice: 2495,
          productId: "prod-nike-rev7",
          variantId: "nike-uk8",
        },
      ],
      total: 2495,
      category: "Fashion",
      returnWindowDays: 15,
      returnDeadline: hoursFromNowISO(18, anchorDate),
      refund: { status: "none", amount: 0 },
      source: "seed",
      invoiceText:
        "Myntra Order Receipt\nOrder No: MYN-9928104721\nItem: Nike Revolution 7 Running Shoes (UK 8)\nAmount Paid: ₹2,495",
    },

    // 3. Return window closing in <=48h (amber)
    {
      id: "ord-philips-fryer",
      store: "Amazon India",
      orderNo: "402-7719402-1194028",
      orderDate: d(5),
      items: [
        {
          name: "Philips Digital Air Fryer HD9252/90",
          variant: "4.1L Digital · Black",
          sku: "PH-HD9252-4L",
          qty: 1,
          unitPrice: 6999,
          productId: "prod-philips-hd9252",
          variantId: "philips-4l",
        },
      ],
      total: 6999,
      category: "Home",
      returnWindowDays: 7,
      returnDeadline: hoursFromNowISO(42, anchorDate),
      refund: { status: "none", amount: 0 },
      warranty: {
        months: 24,
        serial: "PH9252-IND-49201",
        startsOn: d(5),
        expiresOn: addMonthsToISO(d(5), 24),
      },
      source: "seed",
      invoiceText:
        "Amazon.in Order Invoice\nOrder ID: 402-7719402-1194028\nItem: Philips Digital Air Fryer HD9252/90 (4.1L)\nSerial: PH9252-IND-49201\nGrand Total: ₹6,999\nWarranty: 24 Months Philips India",
    },

    // 4. Recent hero phone order: return closes in ~5 days, nearly new 12-month warranty (Mint)
    {
      id: "ord-s24fe-croma",
      store: "Croma",
      orderNo: "CR-2026-884120",
      orderDate: d(2),
      items: [
        {
          name: "Samsung Galaxy S24 FE 5G",
          variant: "256GB · Blue",
          sku: "SM-S721B-256BL",
          qty: 1,
          unitPrice: 47999,
          productId: "prod-s24-fe",
          variantId: "s24fe-256-blue",
        },
      ],
      total: 47999,
      category: "Electronics",
      returnWindowDays: 7,
      returnDeadline: daysFromNowISO(5, anchorDate),
      refund: { status: "none", amount: 0 },
      warranty: {
        months: 12,
        serial: "IMEI-358921094812041",
        startsOn: d(2),
        expiresOn: addMonthsToISO(d(2), 12),
      },
      source: "seed",
      invoiceText:
        "Croma Digital Retail Invoice\nInvoice No: CR-2026-884120\nItem: Samsung Galaxy S24 FE 5G (256GB · Blue)\nIMEI/Serial: IMEI-358921094812041\nNet Payable: ₹47,999\n12 Months Manufacturer Warranty",
    },

    // 5. Quick-commerce groceries (Today / 1 day ago)
    {
      id: "ord-blinkit-fresh",
      store: "Blinkit",
      orderNo: "BLK-90481725",
      orderDate: d(1),
      items: [
        {
          name: "Amul Gold Full Cream Milk Multipack",
          variant: "6 × 1L Pack",
          qty: 1,
          unitPrice: 396,
          productId: "prod-amul-gold",
          variantId: "amul-6pack",
        },
        {
          name: "Farm Fresh Brown Eggs (12 pcs)",
          qty: 1,
          unitPrice: 142,
        },
        {
          name: "Artisanal Sourdough Loaf",
          qty: 1,
          unitPrice: 110,
        },
      ],
      total: 648,
      category: "Groceries",
      returnWindowDays: 0,
      returnDeadline: null,
      source: "seed",
    },

    // 6. Duplicate purchase pair #1 (Flipkart, 5d ago)
    {
      id: "ord-boat-dup-fk",
      store: "Flipkart",
      orderNo: "OD431981102948112000",
      orderDate: d(5),
      items: [
        {
          name: "boAt Airdopes 141 ANC TWS Earbuds",
          variant: "Bold Black",
          qty: 1,
          unitPrice: 1549,
          productId: "prod-boat-141",
          variantId: "boat141-black",
        },
      ],
      total: 1549,
      category: "Electronics",
      returnWindowDays: 7,
      returnDeadline: daysFromNowISO(2, anchorDate),
      source: "seed",
    },

    // 7. Duplicate purchase pair #2 (Amazon India, 9d ago - within 7d of Flipkart order!)
    {
      id: "ord-boat-dup-az",
      store: "Amazon India",
      orderNo: "405-2219847-8841209",
      orderDate: d(9),
      items: [
        {
          name: "boAt Airdopes 141 ANC TWS Earbuds",
          variant: "Bold Black",
          qty: 1,
          unitPrice: 1499,
          productId: "prod-boat-141",
          variantId: "boat141-black",
        },
      ],
      total: 1499,
      category: "Electronics",
      returnWindowDays: 7,
      returnDeadline: d(2), // already closed
      source: "seed",
    },

    // 8. Pending refund ON TRACK
    {
      id: "ord-refund-ontrack",
      store: "Amazon India",
      orderNo: "403-9910421-3309184",
      orderDate: d(10),
      items: [
        {
          name: "Anker 7-in-1 USB-C Hub Adapter",
          variant: "Space Grey",
          qty: 1,
          unitPrice: 4299,
        },
      ],
      total: 4299,
      category: "Electronics",
      returnWindowDays: 10,
      returnDeadline: d(0),
      refund: {
        status: "pending",
        amount: 4299,
        initiatedOn: d(3),
        expectedBy: daysFromNowISO(4, anchorDate),
      },
      source: "seed",
    },

    // 9. Pending refund OVERDUE (red badge)
    {
      id: "ord-refund-overdue",
      store: "Flipkart",
      orderNo: "OD431970091827364000",
      orderDate: d(19),
      items: [
        {
          name: "Noise ColorFit Pro 5 Smartwatch",
          variant: "Midnight Black",
          qty: 1,
          unitPrice: 3499,
        },
      ],
      total: 3499,
      category: "Electronics",
      returnWindowDays: 7,
      returnDeadline: d(12),
      refund: {
        status: "pending",
        amount: 3499,
        initiatedOn: d(14),
        expectedBy: d(5), // overdue by 5 days!
      },
      source: "seed",
    },

    // 10. Quick-commerce Swiggy Instamart (11d ago)
    {
      id: "ord-instamart",
      store: "Swiggy Instamart",
      orderNo: "INSTA-77192041",
      orderDate: d(11),
      items: [
        { name: "Sleepy Owl Cold Brew Cans (Pack of 4)", qty: 1, unitPrice: 320 },
        { name: "Epigamia Greek Yogurt Pack", qty: 2, unitPrice: 110 },
      ],
      total: 540,
      category: "Groceries",
      returnWindowDays: 0,
      returnDeadline: null,
      source: "seed",
    },

    // 11. Subscriptions (Netflix monthly)
    {
      id: "ord-netflix-cur",
      store: "Netflix",
      orderNo: "NF-IND-2026-1198",
      orderDate: d(12),
      items: [
        {
          name: "Netflix Standard Plan (Monthly)",
          variant: "1080p · 2 Screens",
          qty: 1,
          unitPrice: 649,
        },
      ],
      total: 649,
      category: "Subscriptions",
      returnWindowDays: 0,
      returnDeadline: null,
      recurring: { cadence: "monthly" },
      source: "seed",
    },

    // 12. Subscriptions (Disney+ Hotstar monthly overlap)
    {
      id: "ord-hotstar-cur",
      store: "Other",
      orderNo: "HS-SUP-884129",
      orderDate: d(15),
      items: [
        {
          name: "Disney+ Hotstar Super Plan",
          variant: "Monthly Auto-Renew",
          qty: 1,
          unitPrice: 299,
        },
      ],
      total: 299,
      category: "Subscriptions",
      returnWindowDays: 0,
      returnDeadline: null,
      recurring: { cadence: "monthly" },
      source: "seed",
    },

    // 13. Subscriptions (Spotify monthly)
    {
      id: "ord-spotify-cur",
      store: "Spotify",
      orderNo: "SP-PREM-441029",
      orderDate: d(8),
      items: [
        {
          name: "Spotify Premium Individual",
          variant: "Monthly Auto-Renew",
          qty: 1,
          unitPrice: 119,
        },
      ],
      total: 119,
      category: "Subscriptions",
      returnWindowDays: 0,
      returnDeadline: null,
      recurring: { cadence: "monthly" },
      source: "seed",
    },

    // 14. Zepto groceries (~21d ago)
    {
      id: "ord-zepto",
      store: "Zepto",
      orderNo: "ZEP-55192011",
      orderDate: d(21),
      items: [
        { name: "India Gate Basmati Rice 5kg", qty: 1, unitPrice: 685 },
        { name: "Fortune Cold Pressed Mustard Oil 1L", qty: 2, unitPrice: 248 },
      ],
      total: 1181,
      category: "Groceries",
      returnWindowDays: 0,
      returnDeadline: null,
      source: "seed",
    },

    // 15. Credited refund + closed return (~38d ago, last month spend)
    {
      id: "ord-myntra-credited",
      store: "Myntra",
      orderNo: "MYN-6620194812",
      orderDate: d(38),
      items: [
        {
          name: "Levi's Trucker Denim Jacket",
          variant: "Indigo · M",
          qty: 1,
          unitPrice: 2899,
        },
      ],
      total: 2899,
      category: "Fashion",
      returnWindowDays: 15,
      returnDeadline: d(23),
      refund: {
        status: "credited",
        amount: 2899,
        initiatedOn: d(34),
        expectedBy: d(27),
        creditedOn: d(28),
      },
      source: "seed",
    },

    // 16. Last month order with MID-LIFE warranty (~60% remaining, Mint)
    // Using a 6-month warranty started 72 days ago (~108d left of 183d = ~59% Mint!)
    {
      id: "ord-midlife-warranty",
      store: "Reliance Digital",
      orderNo: "RD-4410928371",
      orderDate: d(72),
      items: [
        {
          name: "Logitech MX Master 3S Wireless Mouse",
          variant: "Graphite",
          qty: 1,
          unitPrice: 8995,
        },
      ],
      total: 8995,
      category: "Electronics",
      returnWindowDays: 7,
      returnDeadline: d(65),
      warranty: {
        months: 6,
        serial: "LOGI-MX3S-77129A",
        startsOn: d(72),
        expiresOn: addMonthsToISO(d(72), 6),
      },
      source: "seed",
    },

    // 17. Subscription renewal from previous month + Amazon Prime Annual
    {
      id: "ord-prime-annual",
      store: "Amazon India",
      orderNo: "401-6629104-5501923",
      orderDate: d(41),
      items: [
        {
          name: "Amazon Prime Annual Membership",
          variant: "Yearly Auto-Renew",
          qty: 1,
          unitPrice: 1499,
        },
      ],
      total: 1499,
      category: "Subscriptions",
      returnWindowDays: 0,
      returnDeadline: null,
      recurring: { cadence: "yearly" },
      source: "seed",
    },

    // 18. Warranty EXPIRING SOON (<30 days left -> Amber)
    {
      id: "ord-warranty-expiring",
      store: "Croma",
      orderNo: "CR-2025-119042",
      orderDate: d(343),
      items: [
        {
          name: "Apple iPhone 15",
          variant: "128GB · Black",
          qty: 1,
          unitPrice: 64999,
          productId: "prod-iphone-15",
          variantId: "ip15-128-black",
        },
      ],
      total: 64999,
      category: "Electronics",
      returnWindowDays: 7,
      returnDeadline: d(336),
      warranty: {
        months: 12,
        serial: "F2LZN901Q6J3",
        startsOn: d(343),
        expiresOn: addMonthsToISO(d(343), 12), // ~22 days left!
      },
      source: "seed",
    },

    // 19. Warranty EXPIRED (Muted/Graphite/Red-muted)
    {
      id: "ord-warranty-expired",
      store: "Amazon India",
      orderNo: "404-1182930-9910283",
      orderDate: d(405),
      items: [
        {
          name: "Kindle Paperwhite 11th Gen",
          variant: "16GB · Black",
          qty: 1,
          unitPrice: 13999,
        },
      ],
      total: 13999,
      category: "Electronics",
      returnWindowDays: 10,
      returnDeadline: d(395),
      warranty: {
        months: 12,
        serial: "G001PX12149203AB",
        startsOn: d(405),
        expiresOn: addMonthsToISO(d(405), 12), // expired ~40 days ago
      },
      source: "seed",
    },
  ];

  // Ensure older/newer order sorting is chronological descending
  return orders.sort((a, b) => b.orderDate.localeCompare(a.orderDate));
}

export function generateSeedPriceAlerts(
  anchorDate: Date = new Date()
): PriceAlert[] {
  return [
    {
      id: "alert-ip15-128",
      productId: "prod-iphone-15",
      variantId: "ip15-128-black",
      targetPrice: 59999,
      store: "Amazon India",
      createdAt: daysAgoISO(3, anchorDate),
    },
  ];
}

export function generateSeedGuardWatches(
  orders: Order[],
  anchorDate: Date = new Date()
): GuardWatch[] {
  const watches: GuardWatch[] = [];
  const todayIso = daysAgoISO(0, anchorDate);

  const sony = orders.find((o) => o.id === "ord-sony-xm5");
  if (sony) {
    watches.push({
      orderId: sony.id,
      itemIndex: 0,
      paidPrice: 26990,
      monitorUntil: addDaysToISO(sony.orderDate, 10),
      livePrice: 24490, // ₹2,500 lower! Active red arbitrage alert
      lastChecked: todayIso,
    });
  }

  const philips = orders.find((o) => o.id === "ord-philips-fryer");
  if (philips) {
    watches.push({
      orderId: philips.id,
      itemIndex: 0,
      paidPrice: 6999,
      monitorUntil: addDaysToISO(philips.orderDate, 10),
      livePrice: 6999, // No drop yet
      lastChecked: todayIso,
    });
  }

  const s24fe = orders.find((o) => o.id === "ord-s24fe-croma");
  if (s24fe) {
    watches.push({
      orderId: s24fe.id,
      itemIndex: 0,
      paidPrice: 47999,
      monitorUntil: addDaysToISO(s24fe.orderDate, 10),
      livePrice: 47999, // No drop yet
      lastChecked: todayIso,
    });
  }

  return watches;
}
