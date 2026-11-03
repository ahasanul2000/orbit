# Contact names [CONTACT-NAMES · Ahasanul]

Messenger and Instagram webhooks carry only the customer's id, so a contact can
start as `messenger 4233`. Whichever of webhook and inbox sync saw the customer
first used to decide the name for good.

Now, each time a message arrives for such a contact, its name comes from, in order:

1. the name that came with the message (inbox sync, WhatsApp);
2. the customer's Facebook / Instagram profile;
3. the name they used commenting on the Page's posts.

Each inbox sync also matches the names it read against contacts still on a
placeholder, since it skips messages the webhook already saved.

Only names in the exact generated form are replaced. Anything a person typed stays.

Outside this folder (tagged): `src/lib/meta-webhook.server.ts`,
`src/lib/meta-inbox-sync.server.ts`, `profileName` exported from
`src/features/human-touch/human-touch.server.ts`.
