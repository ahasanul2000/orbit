# Agent defaults [AGENT-DEFAULTS · Ahasanul]

A platform admin sets, once, what new agents start with:

| What | Where it shows up | When |
| --- | --- | --- |
| System prompt, model, temperature | AI Agents → Create agent form | Every time the form opens |
| Handoff keywords and message | A channel's settings on an agent | Until that channel is deployed and saved |
| Common replies | Common replies, for all agents | Once per workspace, with its first new agent |

Everything is a starting value: users can change or delete all of it, and saved
agents, channels and replies are never changed.

- `{{business_name}}` in the prompt is filled with the workspace name.
- `{{phone}}` is left in, and the form reminds the user to replace it.
- The model is used only if the workspace can pick it. Otherwise the agent starts on the free model.

## Where things live

- Defaults: `platform_settings`, key `agent_defaults`. Until an admin saves, the
  built-in ones in `types.ts` are used.
- `workspace_agent_defaults_applied` records which workspaces already got the
  replies. The migration marks every workspace that already has agents, so
  existing workspaces never get them.
- Admin screen: Admin → AI → Agent defaults (`components/agent-defaults-tab.tsx`).

## Files outside this folder (tagged `[AGENT-DEFAULTS · Ahasanul]`)

- `src/lib/agents.functions.ts`: `createAgent` calls `addDefaultRepliesOnce`. That call never throws.
- `src/routes/_app.ai.tsx`: fills the create form and the handoff settings of channels not yet deployed.
- `src/lib/admin-sections.ts`, `src/components/orbit/admin-sidebar.tsx` and
  `src/routes/_app.admin.tsx` add the admin section.

## Going live

```
psql "<connection>" -v ON_ERROR_STOP=1 -f migrations/20261018000000_add_agent_defaults_applied.sql
```

If the migration hasn't run, agents are still created and the forms still fill in.
Only the default replies are skipped, and the skip is logged.
