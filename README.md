# STRONG bus campaign pages

Site for bus.strongpilates.com.au: landing page plus purchase and booking pages for Ashmore, Burleigh, Robina, Southport and Tweed Heads.

Built from the reviewed design in `~/Documents/Codex/2026-12-06/lets/outputs/bus-campaign` with `work/make_production.py` (preview toolbar and notes removed). Hosted on Coolify (170.64.153.122). A push does not deploy: trigger the Coolify deploy API.

## Leads

The landing page keeps its own designed form. On submit it posts to `/api/lead` (`server.mjs`), which:

1. creates or updates the contact in the chosen studio's Grow account (public API, that studio's private integration token),
2. adds the tag `bus campaign`,
3. answers, and the page sends the visitor to `/{studio}/purchase/`. The page redirects even if the save fails, so nobody is stuck.

Each studio's Grow new lead workflow has a "tag added: bus campaign" trigger, so the usual follow-up starts from the tag.

Environment (set in Coolify, never committed): `PIT_ASHMORE`, `PIT_BURLEIGH`, `PIT_ROBINA`, `PIT_SOUTHPORT`, `PIT_TWEED_HEADS`. `DRY_RUN=1` skips Grow entirely for testing. Server logs one JSON line per lead (studio and contact id only).
