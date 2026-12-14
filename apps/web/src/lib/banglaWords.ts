/** 0 to 99 in Bangla words (these don't follow a simple pattern, so they are listed). */
const UNDER_100 = (
  'শূন্য এক দুই তিন চার পাঁচ ছয় সাত আট নয় দশ এগারো বারো তেরো চৌদ্দ পনেরো ষোলো সতেরো আঠারো উনিশ ' +
  'বিশ একুশ বাইশ তেইশ চব্বিশ পঁচিশ ছাব্বিশ সাতাশ আঠাশ ঊনত্রিশ ত্রিশ একত্রিশ বত্রিশ তেত্রিশ চৌত্রিশ পঁয়ত্রিশ ছত্রিশ সাঁইত্রিশ আটত্রিশ ঊনচল্লিশ ' +
  'চল্লিশ একচল্লিশ বিয়াল্লিশ তেতাল্লিশ চুয়াল্লিশ পঁয়তাল্লিশ ছেচল্লিশ সাতচল্লিশ আটচল্লিশ ঊনপঞ্চাশ পঞ্চাশ একান্ন বাহান্ন তিপ্পান্ন চুয়ান্ন পঞ্চান্ন ছাপ্পান্ন সাতান্ন আটান্ন ঊনষাট ' +
  'ষাট একষট্টি বাষট্টি তেষট্টি চৌষট্টি পঁয়ষট্টি ছেষট্টি সাতষট্টি আটষট্টি ঊনসত্তর সত্তর একাত্তর বাহাত্তর তিয়াত্তর চুয়াত্তর পঁচাত্তর ছিয়াত্তর সাতাত্তর আটাত্তর ঊনআশি ' +
  'আশি একাশি বিরাশি তিরাশি চুরাশি পঁচাশি ছিয়াশি সাতাশি আটাশি ঊননব্বই নব্বই একানব্বই বিরানব্বই তিরানব্বই চুরানব্বই পঁচানব্বই ছিয়ানব্বই সাতানব্বই আটানব্বই নিরানব্বই'
).split(' ')

/** Whole taka in Bangla words, using কোটি, লক্ষ, হাজার, শত: 1250 → "এক হাজার দুই শত পঞ্চাশ". */
export function banglaWords(n: number): string {
  n = Math.floor(Math.abs(n))
  if (n < 100) return UNDER_100[n]!
  const parts: string[] = []
  const crore = Math.floor(n / 10_000_000)
  if (crore) parts.push(`${banglaWords(crore)} কোটি`)
  n %= 10_000_000
  const lakh = Math.floor(n / 100_000)
  if (lakh) parts.push(`${UNDER_100[lakh]} লক্ষ`)
  n %= 100_000
  const thousand = Math.floor(n / 1000)
  if (thousand) parts.push(`${UNDER_100[thousand]} হাজার`)
  n %= 1000
  const hundred = Math.floor(n / 100)
  if (hundred) parts.push(`${UNDER_100[hundred]} শত`)
  n %= 100
  if (n) parts.push(UNDER_100[n]!)
  return parts.join(' ')
}

/** "পাঁচ শত টাকা মাত্র" (and poisha if any). */
export function takaInWords(poisha: number): string {
  const taka = Math.floor(poisha / 100)
  const p = poisha % 100
  return `${banglaWords(taka)} টাকা${p ? ` ${banglaWords(p)} পয়সা` : ''} মাত্র`
}
