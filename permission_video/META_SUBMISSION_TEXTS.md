# Meta App Review Submission Texts (Copy & Paste)

মেটা অ্যাপ রিভিউ ফর্ম সাবমিট করার সময় প্রতিটি পারমিশনের বক্সে যে বিবরণ (Description) এবং টেস্টিং ইন্সট্রাকশন লিখতে হয়, তা নিচে রেডি করে দেওয়া হলো। সরাসরি কপি করে পেস্ট করতে পারবেন:

---

## ১. `pages_read_engagement`

### How does your app use pages_read_engagement?
```text
Orbit Chatbot allows business page owners to monitor and read customer comments on their Facebook posts in real time. We use the pages_read_engagement permission to listen to post comments via webhooks so our automated customer support engine and human agents can detect customer queries, FAQs, and price inquiries made on page posts, enabling timely responses and lead capture.
```

### Step-by-step instructions for testing:
```text
1. Log in to Orbit Chatbot at https://orbitchatbot.com
2. Navigate to Settings -> Integrations and connect your Facebook Page.
3. Go to the Comment Automation section to see active comment monitoring rules.
4. From another Facebook account, post a comment (e.g., "Price details please") on any public post of the connected Page.
5. Orbit reads this comment via the webhook (using pages_read_engagement) and logs it into the dashboard for automated response processing.
```

---

## ২. `pages_manage_engagement`

### How does your app use pages_manage_engagement?
```text
Orbit Chatbot uses pages_manage_engagement to automatically or manually reply to customer comments on behalf of the Page. When a user asks a question on a Facebook post, our system uses this permission to post a public response under the comment or like the user's comment, providing immediate customer support.
```

### Step-by-step instructions for testing:
```text
1. Log in to Orbit Chatbot at https://orbitchatbot.com
2. Connect a Facebook Page under Settings -> Integrations.
3. Configure a comment auto-reply rule under Comment Automation (e.g., reply with product details when a customer comments).
4. Leave a comment on a page post.
5. Observe that Orbit Chatbot posts a public reply to that comment on behalf of the Page using pages_manage_engagement.
```

---

## ৩. `pages_manage_posts`

### How does your app use pages_manage_posts?
```text
Orbit Chatbot includes an AI Posts & Content Publishing module that allows business owners to compose, schedule, and publish posts directly to their Facebook Pages. We use pages_manage_posts so users can author text, images, and marketing updates within Orbit and publish them to their Facebook timeline without having to switch between multiple tabs.
```

### Step-by-step instructions for testing:
```text
1. Log in to Orbit Chatbot at https://orbitchatbot.com
2. Connect your Facebook Page under Settings -> Integrations.
3. Navigate to AI Posts -> Create Post.
4. Select the connected Facebook Page, write a caption, optionally attach an image, and click "Publish Now".
5. Visit the Facebook Page timeline to verify that the post is successfully published live on the Page.
```

---

## ৪. Demo / Test Credentials to Provide Meta Reviewers:
```text
App URL: https://orbitchatbot.com
Test Username / Email: orbitacimotors@gmail.com
Password: 12331233
```

