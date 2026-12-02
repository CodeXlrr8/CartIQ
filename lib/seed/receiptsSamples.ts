import { daysAgoISO, daysFromNowISO, formatShortDate } from "@/lib/dates";
import type { SampleReceipt } from "@/lib/types";

export function generateSeedReceiptSamples(
  anchorDate: Date = new Date()
): SampleReceipt[] {
  const orderDate1 = formatShortDate(daysAgoISO(2, anchorDate));
  const returnDate1 = formatShortDate(daysFromNowISO(8, anchorDate));
  const orderDate2 = formatShortDate(daysAgoISO(1, anchorDate));
  const orderDate3 = formatShortDate(daysAgoISO(0, anchorDate));
  const orderDate4 = formatShortDate(daysAgoISO(3, anchorDate));
  const orderDate5 = formatShortDate(daysAgoISO(0, anchorDate));

  return [
    {
      id: "sample-amazon",
      label: "Amazon India order",
      store: "Amazon India",
      text: `Amazon.in order confirmation
Order ID: 402-8471920-6391842
Ordered on ${orderDate1}
Arriving tomorrow by 9 PM

Items Ordered:
1x Samsung Galaxy Buds3 Pro (Silver, ANC) - ₹16,999
Return window closes on ${returnDate1} (10 days replacement window)
1 Year Samsung India Manufacturer Warranty

Payment Method: HDFC Credit Card
Grand Total: ₹16,999`,
    },
    {
      id: "sample-flipkart",
      label: "Flipkart order",
      store: "Flipkart",
      text: `Flipkart Order Confirmation
Order ID: OD332847192048192000
Order Date: ${orderDate2}

1 x Nothing Phone (2a) Plus (256GB, Grey) - Rs. 27,999
Protected Promise Fee - Rs. 19
10 days replacement window available
1 Year Brand Warranty

Amount Paid: ₹28,018`,
    },
    {
      id: "sample-blinkit",
      label: "Blinkit order",
      store: "Blinkit",
      text: `Blinkit Express Delivery Receipt
Order #BLK-58291042
Date: ${orderDate3}

2 x Amul Taaza Homogenised Milk 1L - ₹148
1 x Whole Wheat Sourdough Bread 400g - ₹115
1 x Hass Avocados (2 pcs) - ₹199
Handling Charge - ₹9
Delivery Fee - ₹25

Grand Total: ₹496`,
    },
    {
      id: "sample-croma",
      label: "Croma invoice",
      store: "Croma",
      text: `Croma Digital Retail Tax Invoice
Invoice No: CR-INV-7719402
Order Date: ${orderDate4}

LG 27-inch QHD IPS Monitor 27QN600 (Black) x 1 - ₹21,490
Serial No: LG27Q-99201481B
2 Year Manufacturer Warranty included
Return within 7 days for defective units

Order Total: ₹21,490`,
    },
    {
      id: "sample-netflix",
      label: "Netflix renewal",
      store: "Netflix",
      text: `Netflix Payment Receipt
Receipt ID: NF-884120938
Billing Date: ${orderDate5}

Netflix Standard Monthly Plan (auto-renew) - INR 649
Total Paid: ₹649`,
    },
  ];
}
