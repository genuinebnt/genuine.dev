-- Publishing a post can leave link suggestions in the inbox (AGENT-PLAN §34 W5), so `publishing` joins the sources a
-- proposal may come from. Widening a check only: every stored row already satisfies it.
alter table agent_proposals drop constraint agent_proposals_source_check;
alter table agent_proposals add constraint agent_proposals_source_check
    check (source in ('chat', 'background', 'mcp', 'publishing'));
