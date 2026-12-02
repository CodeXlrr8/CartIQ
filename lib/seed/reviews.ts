import { daysAgoISO } from "@/lib/dates";
import { hashString, mulberry32, pick, randInt } from "@/lib/prng";
import type { Review, ReviewsByProduct } from "@/lib/types";
import { SEED_PRODUCTS } from "./products";

const REVIEWER_NAMES = [
  "Aarav Sharma",
  "Priya Nair",
  "Rohan Kulkarni",
  "Ananya Verma",
  "Vikram Iyer",
  "Sneha Reddy",
  "Kabir Mehta",
  "Neha Deshmukh",
  "Aditya Joshi",
  "Divya Menon",
  "Siddharth Rao",
  "Pooja Kapoor",
  "Karan Malhotra",
  "Meera Krishnan",
  "Arjun Gupta",
  "Ishita Chatterjee",
];

const CREDIBLE_SNIPPETS_HIGH = [
  "Solid build quality and battery easily lasts a full workday with moderate usage.",
  "Delivered on time with sealed packaging. Performance feels snappy and consistent.",
  "Camera clarity in daylight is sharp, though low-light video is slightly soft.",
  "Comfortable fit for long sessions and crisp sound signature out of the box.",
  "Setup took five minutes and thermals stay cool even after extended use.",
  "Worth the price during the bank offer. No heating or connectivity drops so far.",
  "Good everyday reliability. Service center warranty registration went through smoothly.",
  "Display brightness holds up well outdoors in afternoon sun.",
  "Balanced ergonomics and sturdy hinges. Packaging had proper tamper seal.",
  "Consistent speeds and clean software without intrusive bloatware.",
];

const CREDIBLE_SNIPPETS_MID = [
  "Decent overall, though charging speed could be faster at this price.",
  "Works as advertised. Slightly heavier than expected but manageable.",
  "Good value on discount, wait for bank cashback before buying at MRP.",
  "Satisfactory performance after two weeks of daily commute use.",
];

const CREDIBLE_SNIPPETS_LOW = [
  "Box outer seal looked scuffed on delivery, had to verify serial number first.",
  "Not worth full MRP; wait for a genuine price drop.",
];

// Deliberately repetitive templates for suspicious product to trigger 3-gram Jaccard penalty
const SUSPICIOUS_TEMPLATES = [
  "Best earbuds under 2000 value for money awesome bass battery backup super must buy product",
  "Best earbuds under 2000 value for money awesome bass battery backup super recommend everyone",
  "Best earbuds under 2000 value for money awesome bass battery backup super quality nice",
  "Very good product nice sound quality awesome bass battery backup super value for money",
  "Awesome bass battery backup super sound quality best earbuds under 2000 value for money",
];

function generateCredibleReviews(
  productId: string,
  count: number,
  anchorDate: Date
): Review[] {
  const rng = mulberry32(hashString(`reviews:${productId}`));
  const reviews: Review[] = [];

  for (let i = 0; i < count; i += 1) {
    const daysAgo = randInt(rng, 1, 90);
    const roll = rng();
    let rating = 5;
    let text = pick(rng, CREDIBLE_SNIPPETS_HIGH);
    if (roll < 0.08) {
      rating = 2;
      text = pick(rng, CREDIBLE_SNIPPETS_LOW);
    } else if (roll < 0.24) {
      rating = 3;
      text = pick(rng, CREDIBLE_SNIPPETS_MID);
    } else if (roll < 0.56) {
      rating = 4;
    }

    const baseDate = new Date(`${daysAgoISO(daysAgo, anchorDate)}T10:00:00`);
    const offsetMinutes = randInt(rng, 0, 720);
    const timestamp = new Date(
      baseDate.getTime() + offsetMinutes * 60000
    ).toISOString();

    reviews.push({
      id: `${productId}-rev-${i + 1}`,
      rating,
      text: `${text} (Verified batch #${(i % 7) + 1})`,
      date: timestamp,
      verifiedPurchase: rng() > 0.09,
      reviewer: pick(rng, REVIEWER_NAMES),
    });
  }

  return reviews.sort((a, b) => b.date.localeCompare(a.date));
}

function generateSuspiciousReviews(
  productId: string,
  anchorDate: Date
): Review[] {
  const rng = mulberry32(hashString(`reviews:${productId}:suspicious`));
  const reviews: Review[] = [];

  // 44 burst reviews clustered inside a single 32-hour window 5 days ago
  const burstAnchor = new Date(
    `${daysAgoISO(5, anchorDate)}T09:00:00`
  ).getTime();

  for (let i = 0; i < 44; i += 1) {
    const minutesOffset = randInt(rng, 0, 32 * 60);
    const timestamp = new Date(burstAnchor + minutesOffset * 60000).toISOString();
    const isDuplicate = i < 24;
    const text = isDuplicate
      ? SUSPICIOUS_TEMPLATES[i % SUSPICIOUS_TEMPLATES.length]
      : "Superb sound awesome bass amazing product 5 star must buy now";

    reviews.push({
      id: `${productId}-rev-burst-${i + 1}`,
      rating: 5,
      text,
      date: timestamp,
      verifiedPurchase: i % 3 === 0, // ~67% unverified inside burst
      reviewer: `${pick(rng, REVIEWER_NAMES).split(" ")[0]} User${i + 10}`,
    });
  }

  // Remaining 52 older reviews creating J-shaped distribution (5-star & 1-star heavy)
  for (let i = 0; i < 52; i += 1) {
    const daysAgo = randInt(rng, 10, 88);
    const timestamp = new Date(
      `${daysAgoISO(daysAgo, anchorDate)}T14:30:00`
    ).toISOString();
    const isFive = i % 3 !== 0;

    reviews.push({
      id: `${productId}-rev-base-${i + 1}`,
      rating: isFive ? 5 : 1,
      text: isFive
        ? SUSPICIOUS_TEMPLATES[i % SUSPICIOUS_TEMPLATES.length]
        : "Left earbud stopped charging after ten days and mic cuts out on calls.",
      date: timestamp,
      verifiedPurchase: rng() > 0.32,
      reviewer: pick(rng, REVIEWER_NAMES),
    });
  }

  return reviews.sort((a, b) => b.date.localeCompare(a.date));
}

export function generateSeedReviews(
  anchorDate: Date = new Date()
): ReviewsByProduct {
  const result: ReviewsByProduct = {};

  for (const product of SEED_PRODUCTS) {
    if (product.id === "prod-boat-141") {
      result[product.id] = generateSuspiciousReviews(product.id, anchorDate);
    } else {
      const rng = mulberry32(hashString(`revcount:${product.id}`));
      const count = randInt(rng, 68, 96);
      result[product.id] = generateCredibleReviews(product.id, count, anchorDate);
    }
  }

  return result;
}
