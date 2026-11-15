# ভিডিও: `pages_utility_messaging` স্ক্রিন রেকর্ডিং গাইড ও সাবমিশন টেক্সট

<!-- [ORDERS · Ahasanul] Order management, part 2: order updates after 24 hours -->

> **দৈর্ঘ্য:** ২–৩ মিনিট
> **রেকর্ড করার টুল:** Loom / OBS / macOS (Cmd + Shift + 5)

---

### কেন এই ভিডিওটি লাগবে?

মেটা রিভিউয়ার দেখতে চায়: অ্যাপটি এই পারমিশন দিয়ে কাস্টমারকে **শুধু অর্ডারের আপডেট** পাঠায়
(Meta-অনুমোদিত utility template দিয়ে), কোনো অফার বা প্রমোশন না, আর কাস্টমার চাইলে বন্ধ করতে পারে।

---

### রেকর্ডিংয়ের আগে যা রেডি রাখবেন (একদিন আগে)

1. **টেস্ট পেজ** (আপনি অ্যাডমিন) অরবিটে কানেক্ট করা। Super Admin অ্যাকাউন্ট থেকে
   **Settings → Integrations → Facebook Page** কানেক্ট/রিকানেক্ট করুন; তখন
   `pages_utility_messaging` পারমিশন চাওয়া হবে, **Allow** দিন।
2. **Orders → Customer messages → After 24 hours** এ গিয়ে টেস্ট পেজের পাশে **Send to Meta** চাপুন।
   কয়েক ঘণ্টা পর **Check Meta's answer** চাপুন; ৫টাই **Approved** হওয়া পর্যন্ত অপেক্ষা করুন।
3. **আরেকটা ফেসবুক অ্যাকাউন্ট** (কাস্টমার হিসেবে) থেকে টেস্ট পেজে একটা মেসেজ দিন, যেমন
   "Helmet ta ki ache?"। এটা অন্তত **২৫ ঘণ্টা আগে** করতে হবে, যাতে ২৪ ঘণ্টার উইন্ডো পার হয়।
4. ওই চ্যাট থেকে আগেই একটা অর্ডার বানিয়ে রাখুন (Inbox → Create order)।

---

### রেকর্ডিংয়ের ধাপ

#### ধাপ ১: পেজ কানেকশন ও পারমিশন (২০ সেকেন্ড)
1. `https://orbitchatbot.com` এ লগইন করুন।
2. **Settings → Integrations** এ টেস্ট পেজ কানেক্টেড দেখান।

#### ধাপ ২: টেমপ্লেট ও Meta-র অনুমোদন (৩০ সেকেন্ড)
1. **Orders → Customer messages** খুলুন।
2. ৫টা স্ট্যাটাসের (Confirmed, Paid, Shipped, Delivered, Cancelled) ইংরেজি মেসেজ দেখান: সবই অর্ডারের আপডেট।
3. নিচে **After 24 hours (Messenger)** এ টেস্ট পেজের ৫টা টেমপ্লেট **Approved** দেখান।

#### ধাপ ৩: ২৪ ঘণ্টা পর অর্ডার আপডেট পাঠানো (৪০ সেকেন্ড)
1. **Orders** ট্যাবে আগে বানানো অর্ডারটা খুলুন।
2. **History** তে দেখান কাস্টমারের শেষ মেসেজ ২৪ ঘণ্টার বেশি আগে।
3. **Shipped** চাপুন।
4. History তে নতুন লাইন দেখান: **Shipped message · Sent**, নিচে লেখা
   "...so it went with the Meta-approved template (English)."

#### ধাপ ৪: কাস্টমার মেসেজটা পেল (২০ সেকেন্ড)
1. কাস্টমার অ্যাকাউন্টে Messenger খুলে দেখান: "Hi …, your order #… is on the way." এসেছে।

#### ধাপ ৫: কাস্টমার বন্ধ করতে পারে (৩০ সেকেন্ড)
1. কাস্টমার অ্যাকাউন্ট থেকে পেজে লিখুন: **STOP**
2. অরবিটে অর্ডারের স্ট্যাটাস **Delivered** করুন।
3. History তে দেখান: **Not sent** · "The customer asked to stop these messages..."; কাস্টমারের Messenger এ নতুন কিছু আসেনি।

---

### টিপস
- ব্রাউজারের অ্যাড্রেস বার দেখা যায় এমনভাবে রেকর্ড করুন।
- কোনো টোকেন বা পাসওয়ার্ড যেন স্ক্রিনে না আসে।
- ভিডিওতে শুধু অর্ডার আপডেট; কোনো অফার/ডিসকাউন্টের মেসেজ দেখাবেন না।

---

## সাবমিশন টেক্সট (কপি করে App Review ফর্মে দিন)

### How does your app use pages_utility_messaging?

Orbit Chatbot is a customer-messaging tool for small businesses that sell through their Facebook
Page. When a customer orders in Messenger, the business's agent records the order in Orbit
(Orders, created from the customer's own chat). Each time the order's status changes (Confirmed,
Paid, Shipped, Delivered, Cancelled), Orbit sends the customer a short order update in the same
Messenger conversation.

Within 24 hours of the customer's last message the update goes as a standard response. After 24
hours, Orbit uses pages_utility_messaging to send the update with the Page's own utility template,
which the business submits from Orbit and Meta approves. The templates contain only the order
update (customer name and order number); no promotions, offers or marketing are ever sent. Only
customers who messaged the Page and placed an order receive updates, and a customer who replies
"STOP" receives no further order updates.

### Step-by-step instructions for testing

1. Log in at https://orbitchatbot.com with the test credentials provided.
2. Open Settings → Integrations: the test Facebook Page is connected.
3. Open Orders → Customer messages. The five order-status messages are listed; under "After 24
   hours (Messenger)" the Page's templates show as Approved.
4. Open the Orders tab and click an order whose customer last wrote more than 24 hours ago.
5. Click "Shipped". The order's History shows "Shipped message · Sent" (sent with the approved
   template), and the customer's Messenger receives "Hi …, your order #… is on the way."
6. As the customer, reply "STOP" to the Page. Change the order to "Delivered": History shows
   "Not sent" (the customer asked to stop), and nothing more is sent.
