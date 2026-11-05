// Server-only worker for automated AI replies to social media comments.
import { sql } from "@/lib/db.server";
import { aiChat } from "@/lib/ai-provider.server";
import {
  replyFacebookComment,
  replyInstagramComment,
  sendFacebookCommentPrivateReply,
  sendInstagramCommentPrivateReply,
} from "@/lib/comments.server";
import {
  agentCommentReply,
  NO_REPLY,
  allowsPublicPriceOrServiceInfo,
  isAbusiveOrToxicComment,
  isNegativeOrComparativeComment,
  isQuestionOrInquiry,
  isPriceInquiry,
  classifyCommentAction,
  sanitizeDmReply,
  detectCustomerLanguage,
  type CommentReplyInput,
} from "@/features/human-touch/comment-reply.server"; // [HUMAN-TOUCH · Ahasanul]
import { askWhichProductDm, pricesAreKnown } from "@/features/comment-price/price-dm.server"; // [PRICE-DM · Ahasanul]

// [HUMAN-TOUCH · Ahasanul] Says why a comment got no automatic reply (it used to stay silent).
export async function handleNewCommentAutomation(commentId: string): Promise<{ ok: boolean; reason?: string }> {
  const result = await runCommentAutomation(commentId);
  if (!result.ok) console.info("[comment-automation] no reply", { commentId, reason: result.reason });
  return result;
}

async function runCommentAutomation(commentId: string): Promise<{ ok: boolean; reason?: string }> {
  try {
    // 1. Fetch comment details with post and integration info
    const commentRes = await sql(
      `SELECT 
        c.id, c.workspace_id, c.integration_id, c.post_id, c.platform,
        c.external_comment_id, c.parent_external_id, c.sender_id, c.sender_name,
        c.message, c.is_from_page, c.is_hidden, c.ai_replied, c.private_reply_sent,
        p.external_post_id, p.caption AS post_caption, p.media_url, p.media_type,
        p.linked_product_id, p.product_metadata,
        i.credentials, i.external_account_id, i.metadata,
        COALESCE(i.metadata->>'display_name', i.metadata->>'name') AS page_name
      FROM public.social_comments c
      JOIN public.social_posts p ON p.id = c.post_id
      JOIN public.integrations i ON i.id = c.integration_id
      WHERE c.id = $1;`,
      [commentId],
    );

    const comment = commentRes.rows[0];
    if (!comment) return { ok: false, reason: "Comment not found" };

    // Avoid loops: Ignore if comment was posted by the page itself
    if (comment.is_from_page || comment.sender_id === comment.external_account_id) {
      return { ok: false, reason: "Skipping page's own comment to prevent loop" };
    }

    const accessToken = (comment.credentials as any)?.access_token;

    // Skip if comment is already hidden by page or platform
    if (comment.is_hidden) {
      await sql(`UPDATE public.social_comments SET ai_replied = true, updated_at = NOW() WHERE id = $1;`, [comment.id]);
      return { ok: false, reason: "Comment is hidden" };
    }

    // Idempotency: Ignore if already replied or DM'd
    if (comment.ai_replied || comment.private_reply_sent) {
      return { ok: false, reason: "Already handled by AI" };
    }

    // Skip if page admin already manually replied to this comment
    const existingReply = await sql(
      `SELECT id FROM public.social_comments 
       WHERE post_id = $1 AND parent_external_id = $2 AND is_from_page = true LIMIT 1;`,
      [comment.post_id, comment.external_comment_id],
    );
    if (existingReply.rows.length > 0) {
      await sql(`UPDATE public.social_comments SET ai_replied = true WHERE id = $1;`, [comment.id]);
      return { ok: false, reason: "Page already replied to this comment" };
    }

    // 2. Fetch automation settings for this integration
    const settingsRes = await sql(
      `SELECT * FROM public.comment_automation_settings WHERE integration_id = $1;`,
      [comment.integration_id],
    );
    const settings = settingsRes.rows[0];
    if (!settings || !settings.is_enabled) {
      return { ok: false, reason: "Comment automation disabled for this page" };
    }
    // [FEATURE · Ahasanul] Comment replies follow the channel: no reply while the channel is off.
    const channelOn = await sql(
      `SELECT 1 FROM public.agent_deployments WHERE integration_id = $1 AND is_enabled LIMIT 1;`,
      [comment.integration_id],
    );
    if (channelOn.rows.length === 0) {
      return { ok: false, reason: "Channel is off for this page" };
    }

    if (!accessToken) {
      return { ok: false, reason: "Missing page access token" };
    }

    // 3. Resolve AI model
    let model: string | undefined = settings.model?.trim() || undefined;
    let temperature = 0.5;
    if (!model && settings.agent_id) {
      const agentRes = await sql(`SELECT model, temperature FROM public.ai_agents WHERE id = $1;`, [settings.agent_id]);
      if (agentRes.rows[0]) {
        model = agentRes.rows[0].model;
        temperature = Number(agentRes.rows[0].temperature) || 0.5;
      }
    }

    // Optional delay
    if (settings.delay_seconds && settings.delay_seconds > 0) {
      const waitMs = Math.min(settings.delay_seconds, 15) * 1000;
      await new Promise((r) => setTimeout(r, waitMs));
    }

    // 4. Resolve Linked Product for this post (from catalog)
    let linkedProductId = comment.linked_product_id;
    if (!linkedProductId && (comment.post_caption || comment.media_url)) {
      try {
        const { matchPostToCatalog } = await import("@/lib/post-product-matcher.server");
        const matchResult = await matchPostToCatalog(comment.workspace_id, {
          id: comment.post_id,
          caption: comment.post_caption,
          media_url: comment.media_url,
          media_type: comment.media_type,
          platform: comment.platform,
              channelId: comment.integration_id,
        });
        if (matchResult.matched && matchResult.productId) {
          linkedProductId = matchResult.productId;
        }
      } catch (err) {
        console.warn("[comment-automation] on-the-fly post match failed:", err);
      }
    }

    let linkedProduct: any = null;
    if (linkedProductId) {
      const prodRes = await sql(
        `SELECT id, name, sku, price, compare_at_price, currency, status,
                specification, warranty, attributes, stock_quantity, track_stock, action_url
         FROM public.catalog_items
         WHERE id = $1 AND workspace_id = $2;`,
        [linkedProductId, comment.workspace_id],
      );
      linkedProduct = prodRes.rows[0] || null;
    }

    // [HUMAN-TOUCH · Ahasanul] The Page's own agent (same prompt, knowledge and
    // model as chat) writes the reply when there is one; otherwise the prompts below.
    const agentInput: Omit<CommentReplyInput, "kind" | "history"> = {
      workspaceId: comment.workspace_id,
      integrationId: comment.integration_id,
      platform: comment.platform,
      settingsAgentId: settings.agent_id,
      credentials: comment.credentials,
      externalAccountId: comment.external_account_id,
      senderName: comment.sender_name,
      message: comment.message,
      postCaption: comment.post_caption,
      externalPostId: comment.external_post_id,
      extraInstructions: settings.custom_instructions,
      linkedProduct,
    };

    // -------------------------------------------------------------
    // UNIFIED COMMENT AUTOMATION:
    // 1. Helpful Private Message (DM with post/product details or polite wait message)
    // 2. Contextual Public Comment Reply (Thanking, and to check the inbox if a message went)
    // -------------------------------------------------------------

    // Build conversation thread context for public thread
    const threadHistory: Array<{ role: "user" | "assistant"; content: string }> = [];
    if (comment.parent_external_id) {
      const historyRes = await sql(
        `SELECT sender_name, message, is_from_page, created_at
         FROM public.social_comments
         WHERE post_id = $1 
           AND (external_comment_id = $2 OR parent_external_id = $2)
           AND id != $3
         ORDER BY created_at ASC
         LIMIT 10;`,
        [comment.post_id, comment.parent_external_id, comment.id],
      );

      for (const h of historyRes.rows) {
        threadHistory.push({
          role: h.is_from_page ? "assistant" : "user",
          content: `${h.sender_name}: ${h.message}`,
        });
      }
    }

    // -------------------------------------------------------------
    // AI DECISION / CLASSIFICATION LAYER:
    // First, AI analyzes the comment intent in the context of the Page, post caption, and admin instructions:
    // 1. "HIDE": Abusive slurs, vulgarity, scam/fraud accusations -> Auto-hide on Meta, no reply, no DM.
    // 2. "IGNORE": Competitor praise (e.g. Tata on Mahindra), negative criticism, complaints -> Leave visible on Meta, no reply, no DM.
    // 3. "REPLY_AND_DM": Genuine customer inquiry (price, specs, showroom, ordering) -> Send private DM + public reply.
    // 4. "REPLY_PUBLIC_ONLY": Compliment, greeting, general appreciation of page/product -> Reply warmly in public only, no DM.
    // -------------------------------------------------------------
    const pageDisplayName =
      comment.page_name ||
      (typeof comment.metadata === "object" && comment.metadata !== null
        ? (comment.metadata as any)?.display_name || (comment.metadata as any)?.name
        : undefined) ||
      undefined;

    const classification = await classifyCommentAction({
      commentText: comment.message,
      senderName: comment.sender_name,
      postCaption: comment.post_caption,
      pageName: pageDisplayName,
      productName: linkedProduct?.name,
      customInstructions: settings.custom_instructions,
      workspaceId: comment.workspace_id,
      integrationId: comment.integration_id,
      model,
    });

    if (classification.decision === "HIDE") {
      if (accessToken && comment.external_comment_id) {
        try {
          const { toggleSocialCommentHidden } = await import("@/lib/comments.server");
          await toggleSocialCommentHidden({
            platform: comment.platform as "facebook" | "instagram",
            commentId: comment.external_comment_id,
            hide: true,
            accessToken,
          });
        } catch (hideErr) {
          console.warn("[comment-automation] Meta auto-hide error:", hideErr);
        }
      }
      await sql(
        `UPDATE public.social_comments SET is_hidden = true, ai_replied = true, updated_at = NOW() WHERE id = $1;`,
        [comment.id],
      );
      return { ok: false, reason: `Abusive comment automatically hidden: ${classification.reason}` };
    }

    if (classification.decision === "IGNORE") {
      await sql(
        `UPDATE public.social_comments SET is_hidden = false, ai_replied = true, updated_at = NOW() WHERE id = $1;`,
        [comment.id],
      );
      return { ok: false, reason: `Comment ignored: ${classification.reason}` };
    }

    // Step 1: Send Private DM Reply ONLY when decision is "REPLY_AND_DM" (or customer asked an inquiry)
    const shouldSendDm =
      classification.decision === "REPLY_AND_DM" ||
      (classification.decision !== "IGNORE" && classification.decision !== "HIDE" && isQuestionOrInquiry(comment.message));
    let dmSent = false;
    let plannedPublic: string | null = null;
    let dmText = "";

    if (shouldSendDm) {
      try {
        const lang = detectCustomerLanguage(comment.message);
        const priceAsked = isPriceInquiry(comment.message);

        // [PRICE-DM · Ahasanul] A price question with no linked Inventory product goes to the AI too
        // (it reads the post, the Page's instructions and knowledge base); the fixed "which product?"
        // message is now the safety net below.
        const agentDm = await agentCommentReply({ ...agentInput, kind: "dm" });
        if (agentDm === NO_REPLY) {
          const isAbusive = isAbusiveOrToxicComment(comment.message);
          if (isAbusive && accessToken && comment.external_comment_id) {
            try {
              const { toggleSocialCommentHidden } = await import("@/lib/comments.server");
              await toggleSocialCommentHidden({
                platform: comment.platform as "facebook" | "instagram",
                commentId: comment.external_comment_id,
                hide: true,
                accessToken,
              });
            } catch (hideErr) {
              console.warn("[comment-automation] Meta auto-hide on NO_REPLY error:", hideErr);
            }
          }
          await sql(`UPDATE public.social_comments SET is_hidden = $1, ai_replied = true, updated_at = NOW() WHERE id = $2;`, [
            isAbusive,
            comment.id,
          ]);
          return { ok: false, reason: isAbusive ? "Abusive comment hidden" : "Comment ignored without reply" };
        } else if (agentDm) {
          dmText = sanitizeDmReply(agentDm.trim());
        } else {
          const productDetailsStr = linkedProduct
            ? `\nVERIFIED PRODUCT DETAILS (FROM INVENTORY):
- Product Name: ${linkedProduct.name} (SKU: ${linkedProduct.sku || "N/A"})
- Price (MRP): ${linkedProduct.price} ${linkedProduct.currency || "BDT"}
- Stock Status: ${linkedProduct.track_stock && Number(linkedProduct.stock_quantity ?? 0) <= 0 ? "Out of Stock" : "In Stock"}
${linkedProduct.warranty ? `- Warranty: ${linkedProduct.warranty}` : ""}
${linkedProduct.specification ? `- Specs: ${linkedProduct.specification}` : ""}
${linkedProduct.action_url ? `- Direct Order Link: ${linkedProduct.action_url}` : ""}`
            : "";

        const dmInstructions = (settings.custom_instructions || "")
          .split("\n")
          .filter((line: string) => !/পাবলিক|public|কমেন্টের\s*পাবলিক|ইনবক্স\s*চেক/i.test(line))
          .join(" ")
          .trim();

        const dmPrompt = `You are an AI brand & sales representative sending a private direct message to a customer who commented on our post.
PAGE & BRAND INSTRUCTIONS:
${dmInstructions || "Greet warmly, provide accurate product and post details answering the customer's comment. If unknown, politely ask them to wait for a marketing officer."}

POST CONTEXT / CAPTION:
${comment.post_caption || "(No caption provided)"}
${productDetailsStr}

CUSTOMER COMMENT:
"${comment.message}"

ACCURATE INFORMATION PROTOCOL (CRITICAL):
- ABUSIVE OR OFFENSIVE COMMENTS: If the customer's comment is abusive, insulting, vulgar, foul-mouthed, or offensive, output exactly [no-reply] and nothing else.
- STRICT INBOX IDENTITY (CRITICAL): THIS MESSAGE IS ALREADY INSIDE THE CUSTOMER'S PRIVATE INBOX / MESSENGER. ABSOLUTELY NEVER say "ইনবক্সে পাঠিয়ে দিচ্ছি", "ইনবক্সে পাঠাচ্ছি", "ইনবক্স চেক করুন", "sending to your inbox", or "check your inbox". Such statements make no sense inside the inbox and are strictly forbidden!
- COMMON INQUIRY WORDS ARE NOT PRODUCTS: NEVER treat general inquiry words (such as "দাম", "dam", "price", "rate", "cost", "koto", "details", "info") as product names! NEVER say '"দাম" সম্পর্কিত তথ্য' or '"price" সংক্রান্ত বিস্তারিত'.
- UNKNOWN OR UNLINKED PRODUCT PRICE INQUIRY: If the customer asks about price ("dam", "price", "দাম কত?") and NO verified product or price is confirmed in inventory for this post:
  * Do NOT claim that price details are being sent.
  * Do NOT say '"দাম" সম্পর্কিত বিস্তারিত তথ্য পাঠিয়ে দিচ্ছি'.
  * Simply and politely ask which specific product or service from the post they are interested in (e.g. "আপনি কোন সার্ভিস বা পণ্যটি নিয়ে জানতে চাচ্ছেন—সেটা একটু বললে আমি আরও সঠিকভাবে সাহায্য করতে পারি।").
- Answer their question or respond to their comment with accurate information based on the verified product details, post caption, and knowledge base.
- If the comment asks about price, specs, stock or ordering and the product is verified in inventory: provide the exact verified details.
- COMPETITOR BRANDS, UNRELATED PRODUCTS & OFF-TOPIC QUESTIONS (SMART MARKETING PROTOCOL):
  * If the customer asks about another company/brand, an unlisted model/product, or asks an irrelevant question:
  * Politely explain that this page specializes in our verified services/products, and warmly recommend our similar or popular offerings from our catalog, inviting them to ask about our services. Never give dead-end answers.
- If the comment is a general remark or compliment (e.g. 'valo', 'nice', 'gari valo'): warmly thank them for their appreciation of our product/post, share the key verified details of this product, and offer assistance.
- If unknown or the product is not in inventory/catalog: Act like a professional marketing officer and politely ask them to wait a moment while a representative checks and connects with them.
- This message IS the inbox message: never tell them to check their inbox.

PRODUCT & ITEM REFERENCING RULES (CRITICAL):
- ONLY reference a specific product name if confirmed in our verified inventory or post caption.
- NEVER invent, assume, or extract words from the customer's comment as a product name (for example, if the customer writes "JAC Gari valo", "valo", "darun", etc., and "JAC" is not in our inventory, NEVER invent or say "JAC গাড়ি" or "JAC car").
- If the product is confirmed in inventory/post: Answer their specific question (quote exact price, stock, and warranty if asked).
- If unknown or the product is not in inventory/catalog: Act like a professional marketing officer and politely ask them to wait a moment while a representative checks and connects with them.

${(() => {
  const lang = detectCustomerLanguage(comment.message);
  if (lang === "english") {
    return `EXACT SCRIPT & LANGUAGE MATCHING (CRITICAL):
- The customer wrote their comment in ENGLISH ("${comment.message}").
- You MUST reply strictly in plain ENGLISH (e.g. "Thank you for your interest!").
- ABSOLUTELY NEVER reply in Banglish (no "apnar", "jonno", "dhonnobad", etc.) and NEVER reply in Bengali script.
- Address the customer as "Sir" or "Ma'am" in English.`;
  }
  return `EXACT SCRIPT & LANGUAGE MATCHING (CRITICAL):
- The customer wrote in ${lang === "bengali" ? "BENGALI SCRIPT (বাংলা বর্ণমালা)" : "BANGLISH / Romanized Bengali"} ("${comment.message}").
- You MUST write your entire response STRICTLY IN PROPER BENGALI SCRIPT (বাংলা হরফ/বর্ণমালায়) (e.g. "ধন্যবাদ আপনার আগ্রহের জন্য! 😊").
- ABSOLUTELY NEVER reply in Banglish using English letters. NEVER write Romanized Bengali words (no "apnar", "dhonnobad", "inbox e message", etc.).
- Address the customer as "স্যার" or "ম্যাম" in Bengali script.`;
})()}

GUIDELINES:
- Output ONLY the message text for the private inbox message.
- 1-3 clear, helpful sentences.`;

        const aiRes = await aiChat(
          { model, temperature, messages: [{ role: "system", content: dmPrompt }] },
          { workspaceId: comment.workspace_id, integrationId: comment.integration_id, feature: "comment_reply" },
        );
        const aiJson: any = aiRes ? await aiRes.json().catch(() => ({})) : {};
        dmText = sanitizeDmReply((aiJson?.choices?.[0]?.message?.content ?? "").trim());
        }

        // [PRICE-DM · Ahasanul] Safety net: an amount the Page never wrote down doesn't go out.
        if (
          priceAsked &&
          !linkedProduct &&
          dmText &&
          !(await pricesAreKnown(dmText, {
            integrationId: comment.integration_id,
            settingsAgentId: settings.agent_id,
            workspaceId: comment.workspace_id,
            texts: [comment.post_caption, settings.custom_instructions, comment.message],
          }))
        ) {
          dmText = askWhichProductDm(lang);
        }

        // [COMMENT-RULES · Ahasanul] Written before the message goes: if the Page's rules
        // say to stay silent on this comment, nothing goes out at all.
        if (dmText) {
          plannedPublic = await agentCommentReply({
            ...agentInput,
            kind: "public",
            history: threadHistory,
            dmSent: true,
          });
          if (plannedPublic === NO_REPLY) {
            const isAbusive = isAbusiveOrToxicComment(comment.message);
            if (isAbusive && accessToken && comment.external_comment_id) {
              try {
                const { toggleSocialCommentHidden } = await import("@/lib/comments.server");
                await toggleSocialCommentHidden({
                  platform: comment.platform as "facebook" | "instagram",
                  commentId: comment.external_comment_id,
                  hide: true,
                  accessToken,
                });
              } catch (hideErr) {
                console.warn("[comment-automation] Meta auto-hide on plannedPublic NO_REPLY error:", hideErr);
              }
            }
            await sql(`UPDATE public.social_comments SET is_hidden = $1, ai_replied = true, updated_at = NOW() WHERE id = $2;`, [
              isAbusive,
              comment.id,
            ]);
            return { ok: false, reason: isAbusive ? "Abusive comment hidden" : "Comment ignored without reply" };
          }
        }

        if (dmText) {
          if (comment.platform === "facebook") {
            await sendFacebookCommentPrivateReply(comment.external_comment_id, dmText, accessToken);
            dmSent = true;
          } else {
            await sendInstagramCommentPrivateReply(comment.external_comment_id, dmText, accessToken);
            dmSent = true;
          }

          if (dmSent) {
            await sql(
              `UPDATE public.social_comments 
               SET private_reply_sent = true, ai_reply_text = $1, updated_at = NOW() 
               WHERE id = $2;`,
              [dmText, comment.id],
            );

            try {
              const { inboxEvents } = await import("@/lib/inbox-events.server");
              inboxEvents.emit(`inbox:${comment.workspace_id}`, {
                type: "comment",
                postId: comment.post_id,
                commentId: comment.id,
                senderName: "Page AI",
                message: dmText,
                platform: comment.platform,
                channelId: comment.integration_id,
                isFromPage: true,
              });
            } catch (e) {
              console.warn("[comment-automation] SSE DM emit error:", e);
            }
          }
        }
      } catch (dmErr: any) {
        console.warn("[comment-automation] Private DM send notice:", dmErr?.message || dmErr);
      }
    }

    // Step 2: Generate & Post Public Comment Reply
    let metaReplyId: string | null = null;
    let publicReplyText = "";
    try {
      // [COMMENT-RULES · Ahasanul] Written again if the message didn't go, so it won't promise one.
      const agentReply =
        dmSent && plannedPublic
          ? plannedPublic
          : await agentCommentReply({
              ...agentInput,
              kind: "public",
              history: threadHistory,
              dmSent,
            });
      // Auto-hide comment on Meta ONLY if comment is abusive/toxic; otherwise leave visible without reply
      if (agentReply === NO_REPLY) {
        const isAbusive = isAbusiveOrToxicComment(comment.message);
        if (isAbusive && accessToken && comment.external_comment_id) {
          try {
            const { toggleSocialCommentHidden } = await import("@/lib/comments.server");
            await toggleSocialCommentHidden({
              platform: comment.platform as "facebook" | "instagram",
              commentId: comment.external_comment_id,
              hide: true,
              accessToken,
            });
          } catch (hideErr) {
            console.warn("[comment-automation] Meta auto-hide on agentReply NO_REPLY error:", hideErr);
          }
        }
        await sql(`UPDATE public.social_comments SET is_hidden = $1, ai_replied = true, updated_at = NOW() WHERE id = $2;`, [
          isAbusive,
          comment.id,
        ]);
        return dmSent ? { ok: true } : { ok: false, reason: isAbusive ? "Abusive comment hidden" : "Comment ignored without reply" };
      }
      if (agentReply) {
        publicReplyText = agentReply.trim();
      } else {
        const allowPublicPrice = allowsPublicPriceOrServiceInfo(settings.custom_instructions);
        const productInfo = linkedProduct
          ? allowPublicPrice
            ? `VERIFIED PRODUCT (INVENTORY):\n- Product: ${linkedProduct.name} (SKU: ${linkedProduct.sku || "N/A"})\n- Price: ${linkedProduct.price} ${linkedProduct.currency || "BDT"}`
            : `VERIFIED PRODUCT (INVENTORY):\n- Product: ${linkedProduct.name} (SKU: ${linkedProduct.sku || "N/A"})\n(DO NOT state price in public comment; ask them to check inbox for price)`
          : `No verified inventory product is matched with this post.`;

        const publicPrompt = `You are an AI brand representative replying to a customer's comment under a post on ${comment.platform === "instagram" ? "Instagram" : "Facebook"}.
PAGE & BRAND INSTRUCTIONS:
${settings.custom_instructions || "Warmly thank the customer for their comment, acknowledge their question, and politely ask them to check their inbox/direct messages for details."}

POST CONTEXT / CAPTION:
${comment.post_caption || "(No caption provided)"}

${productInfo}

CUSTOMER COMMENT:
"${comment.message}"

DEFAULT PUBLIC COMMENT RULE:
- ABUSIVE OR OFFENSIVE COMMENTS: If the customer's comment is abusive, insulting, vulgar, foul-mouthed, or offensive, output exactly [no-reply] and nothing else.
- NEVER quote product price, cost, or technical specifications in this public comment unless Comment AI Instructions explicitly state to do so.
- Output ONLY 1 short, polite sentence that warmly thanks the customer and politely asks them to check their inbox message for details.
- Do NOT describe the Page, do NOT invent company details, and do NOT mention or guess unknown brand or product names.

PRODUCT & ITEM REFERENCING RULES (CRITICAL):
- ONLY reference a specific product name if that product is explicitly confirmed in our verified inventory or post caption.
- NEVER invent, assume, or extract words from the customer's comment as a product name (for example, if the customer writes "JAC Gari valo", "valo", "darun", etc., and "JAC" is not in our inventory, NEVER invent or say "JAC গাড়ি" or "JAC car").
- If the product is confirmed in inventory/post and customer asks about it: You may mention the verified product name.
- If the product is NOT confirmed or the comment is general (e.g. general compliment, random remark): Keep the reply completely general without naming any product (e.g. "ধন্যবাদ আপনার আগ্রহের জন্য! বিস্তারিত তথ্যের জন্য দয়া করে আপনার ইনবক্স চেক করুন 😊").

${(() => {
  const lang = detectCustomerLanguage(comment.message);
  if (lang === "english") {
    return `EXACT SCRIPT & LANGUAGE MATCHING (CRITICAL):
- The customer wrote their comment in ENGLISH ("${comment.message}").
- You MUST reply strictly in plain ENGLISH (e.g. "Thank you for your comment! Please check your inbox for details 😊").
- ABSOLUTELY NEVER reply in Banglish (no "apnar", "jonno", "dhonnobad", etc.) and NEVER reply in Bengali script.
- Address the customer as "Sir" or "Ma'am" in English.`;
  }
  return `EXACT SCRIPT & LANGUAGE MATCHING (CRITICAL):
- The customer wrote in ${lang === "bengali" ? "BENGALI SCRIPT (বাংলা বর্ণমালা)" : "BANGLISH / Romanized Bengali"} ("${comment.message}").
- You MUST reply strictly in PROPER BENGALI SCRIPT (বাংলা হরফ/বর্ণমালায়) (e.g. "ধন্যবাদ আপনার আগ্রহের জন্য! বিস্তারিত তথ্যের জন্য দয়া করে আপনার ইনবক্স চেক করুন 😊").
- ABSOLUTELY NEVER reply in Banglish using English letters.
- Address the customer as "স্যার" or "ম্যাম" in Bengali script.`;
})()}

GUIDELINES:
- Output ONLY 1-2 short, polite sentences for the public comment.
${dmSent ? "- Warmly thank them and tell them that details have been sent to their inbox, requesting them to check it." : "- No private message was sent. Do not mention the inbox or details being sent, whatever is said above. Just thank them warmly."}`; // [COMMENT-RULES · Ahasanul]

        const messages: Array<{ role: "system" | "user" | "assistant"; content: string }> = [
          { role: "system", content: publicPrompt },
          ...threadHistory,
          { role: "user", content: `${comment.sender_name}: ${comment.message}` },
        ];

        const aiRes = await aiChat(
          { model, temperature, messages },
          { workspaceId: comment.workspace_id, integrationId: comment.integration_id, feature: "comment_reply" },
        );
        const aiJson: any = aiRes ? await aiRes.json().catch(() => ({})) : {};
        publicReplyText = (aiJson?.choices?.[0]?.message?.content ?? "").trim();
      }

      if (!publicReplyText) {
        const lang = detectCustomerLanguage(comment.message);
        // [COMMENT-RULES · Ahasanul] The inbox only when a message went there.
        if (dmSent) {
          publicReplyText =
            lang === "english"
              ? "Thank you for your comment! Please check your inbox for details 😊"
              : "ধন্যবাদ আপনার কমেন্টের জন্য! বিস্তারিত জানতে দয়া করে আপনার ইনবক্স চেক করুন 😊";
        } else {
          publicReplyText =
            lang === "english"
              ? "Thank you for your comment! 😊"
              : "ধন্যবাদ আপনার কমেন্টের জন্য! 😊";
        }
      }

      if (comment.platform === "facebook") {
        const posted = await replyFacebookComment(comment.external_comment_id, publicReplyText, accessToken);
        metaReplyId = posted?.id || null;
      } else {
        const posted = await replyInstagramComment(comment.external_comment_id, publicReplyText, accessToken);
        metaReplyId = posted?.id || null;
      }

      // Record page's public reply in social_comments
      if (metaReplyId) {
        await sql(
          `INSERT INTO public.social_comments (
            workspace_id, integration_id, post_id, platform, external_comment_id, parent_external_id, sender_id, sender_name, message, is_from_page, is_hidden, ai_replied, created_at, updated_at
          ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, true, false, true, NOW(), NOW())
          ON CONFLICT (integration_id, external_comment_id) DO UPDATE SET
            ai_replied = true,
            updated_at = NOW();`,
          [
            comment.workspace_id,
            comment.integration_id,
            comment.post_id,
            comment.platform,
            metaReplyId,
            comment.external_comment_id,
            comment.external_account_id,
            "Page AI",
            publicReplyText,
          ],
        );
      }

      // Mark original comment as ai_replied = true
      await sql(
        `UPDATE public.social_comments 
         SET ai_replied = true, ai_reply_text = COALESCE(ai_reply_text, $1), updated_at = NOW() 
         WHERE id = $2;`,
        [publicReplyText, comment.id],
      );

      // Emit SSE for public comment reply
      try {
        const { inboxEvents } = await import("@/lib/inbox-events.server");
        inboxEvents.emit(`inbox:${comment.workspace_id}`, {
          type: "comment",
          postId: comment.post_id,
          commentId: metaReplyId || comment.id,
          senderName: "Page AI",
          message: publicReplyText,
          platform: comment.platform,
              channelId: comment.integration_id,
          isFromPage: true,
        });
      } catch (e) {
        console.warn("[comment-automation] SSE emit error:", e);
      }
    } catch (pubErr: any) {
      console.error("[comment-automation] Public comment reply FAILED:", pubErr?.message || pubErr);
    }

    return { ok: true };
  } catch (error: any) {
    console.error("[comment-automation] Error processing automation:", error);
    return { ok: false, reason: error?.message || "Internal error" };
  }
}
