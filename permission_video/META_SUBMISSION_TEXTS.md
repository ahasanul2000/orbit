# Meta App Review Submission Texts (Copy & Paste)

Ready-to-use descriptions, step-by-step testing instructions, and corresponding screen recording video references for Meta App Review submission forms:

---

## 1. `pages_read_engagement`

> [!NOTE]
> **Video file to upload:** `pages_read_and_manage_engagement.webm`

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

## 2. `pages_read_user_content`

> [!NOTE]
> **Video file to upload:** `pages_read_and_manage_engagement.webm`  
> *Note: Meta requires `pages_read_user_content` as a prerequisite before granting `pages_manage_engagement` to read user comment content before managing replies.*

### How does your app use pages_read_user_content?
```text
Orbit Chatbot allows business page owners to read and monitor user-generated content—specifically customer comments, inquiries, and feedback posted by users on Page posts. We use pages_read_user_content to access the full comment text, user questions, and nested replies left by customers on our Facebook Page posts. This user content is loaded into Orbit's unified Social Comments dashboard so business operators and automated rules can understand customer needs, analyze customer sentiment, and formulate accurate replies.
```

### Step-by-step instructions for testing:
```text
1. Log in to Orbit Chatbot at https://orbitchatbot.com
2. Navigate to Settings -> Integrations and ensure the Facebook Page is connected.
3. Open the "Comments" tab from the sidebar to view posts and customer comments.
4. From a separate Facebook test user account, post a comment (e.g. "What is the warranty policy on this product?") on a public post of the connected Page.
5. In Orbit Chatbot's Comments feed, verify that the user-generated comment text and inquiry are retrieved and displayed in real time (using pages_read_user_content) so the business can review and engage with the customer's question.
```

---

## 3. `pages_manage_engagement`

> [!NOTE]
> **Video file to upload:** `pages_read_and_manage_engagement.webm`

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

## 4. `pages_manage_posts`

> [!NOTE]
> **Video file to upload:** `pages_manage_posts.webm`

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

## 5. Demo / Test Account Credentials for Meta Reviewers:
```text
App URL: https://orbitchatbot.com
Test Username / Email: shishir4472@gmail.com
Password: 12331233
```

