# STRONG bus campaign pages

Static site for bus.strongpilates.com.au: landing page plus purchase and booking pages for Ashmore, Burleigh, Robina, Southport and Tweed Heads.

Built from the reviewed design in `~/Documents/Codex/2026-12-06/lets/outputs/bus-campaign` with `work/make_production.py` (preview toolbar and notes removed). Hosted on Coolify (170.64.153.122). A push does not deploy: trigger the Coolify deploy API.

Leads: each studio's existing Grow "Bus Campaign" form is embedded on the landing page. Grow creates the contact in that studio, the form workflows add the `bus campaign` tag and start the usual new lead follow-up, and the form redirects to `/{studio}/purchase/`.
