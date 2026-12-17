# Changelog

## Unreleased

- Fixed: the web agent no longer sends custom step and time limits, which most TinyFish accounts can't use yet.
- Fixed: runs that wait in TinyFish's queue for a free browser no longer time out. The agent wait is now up to 13 minutes and each background job up to 15.
- Now doing shows "Waiting for a free TinyFish browser" until the run starts, then "Opening the website" with the Watch live link.

## 0.1.0

- Research with TinyFish command on Company records (pinned, Cmd+K), up to 25 companies per run, one background job per company.
- TinyFish Search (website lookup, recent news), Fetch (homepage, social links) and the web agent (pricing and careers pages, structured JSON).
- Company fields: TinyFish status, What they do, Pricing, Open roles, Latest news, TinyFish sources, Researched at, TinyFish notes, Watch live, Now doing.
- The web agent runs streamed: each row shows a live browser link and the agent's current step while it works.
- TinyFish research view and sidebar entry, Research with TinyFish workflow action, `tinyfish_research_company` AI tool.
