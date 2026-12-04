# How top product companies build transactional email (research for the Front Page rollout, 2026-12-04)

Sam's note: "optimize it for email. At the moment you make them like web pages." Below is what real product emails do, then
what we changed in Concept A because of it.

## Sources opened
- Linear login code email, react-email recreation: https://raw.githubusercontent.com/resend/react-email/canary/apps/demo/emails/Community/magic-links/linear-login-code.tsx
- Slack confirm email, react-email recreation: https://raw.githubusercontent.com/resend/react-email/canary/apps/demo/emails/Community/magic-links/slack-confirm.tsx
- Vercel team invite, react-email recreation: https://raw.githubusercontent.com/resend/react-email/canary/apps/demo/emails/Community/notifications/vercel-invite-user.tsx
- Notion's real emails (15 captured, Sequenzy): https://www.sequenzy.com/email-examples/brands/notion
- Postmark transactional design guide: https://github.com/ActiveCampaign/postmark-skills/blob/main/postmark-email-best-practices/references/transactional-design.md
- Search excerpts (not opened in full, used only as corroboration): everymessage.com transactional best practices (600 to 640px,
  single column, key fact and one action at the top, readable with images off and in dark mode), Bento email design guide
  (body 16 to 18px, headlines 22 to 24px), Litmus bulletproof buttons (live-text buttons survive image blocking), Loops
  notification examples (magic link = one button, one line for "didn't ask"), Blazalek (preheader under 90 characters),
  HappySupport on Linear's welcome ("six lines of text", one CTA, plain-text feel).

## What they do
| Pattern | What the examples show |
|---|---|
| Width | Linear 560px container, Vercel 465px, Postmark and everymessage 600px. Nobody goes wider than 600. |
| Header | Tiny. Linear: a 42x42 logo, nothing else. Vercel: a 40x37 mark. Slack: a 120x36 wordmark. No hero, no banner. |
| Headline | One line, 20 to 24px (Linear 24px regular, Notion 20px "Login", Vercel 24px). The headline says the fact. |
| Body length | Very short. Linear magic link: heading, button, one sentence, code, footer link. Notion login: heading, link, code, one "ignore" line. Linear welcome: about six lines. |
| CTA | Exactly one primary action (Notion: 93% of its emails are single CTA). It sits right under the headline (Linear: button straight after the heading). |
| Fallback | A plain copy-paste link or code under the button (Vercel "or copy and paste this URL", Linear code). |
| Text first | The message is live text; the only image is the logo. Buttons are HTML, so the email still works with images off. |
| Preheader | Always set and short: Linear "Your login code for Linear", Slack "Confirm your email address", Vercel "Join {name} on Vercel". 73% of Notion's emails set one. |
| "Didn't ask?" | One small grey line: "If you didn't request this email, there's nothing to worry about, you can safely ignore it." (Slack) |
| Footer | Small grey text (12 to 14px), a hairline above it, the product name as a link. No big sign-off block. |
| Colour | White or near-white background, near-black text, one brand colour on the button. Nothing that breaks when a client inverts it. |
| Image weight | One small logo (a few KB). Decorative art is rare in transactional mail. |
| Letter, not page | Left aligned, one column, no grid, no sections with their own headings, no nav. It reads top to bottom in five seconds. |

## What we changed in Concept A because of this
1. Masthead: the 440px wordmark is gone. Now a 140px logo on the left and the dateline on the right on one line, under it the
   newspaper's thin-thick rule (the one Front Page signature we kept). About 48px tall instead of about 200px.
2. Headline: 44px two-line serif became a 28px serif line (24px on phones) with the red full stop. The red kicker above it
   (Stop press, Extra, First edition, Reprint, "<name> edition") carries the newspaper idea in one small line.
3. CTA moved up: the button now sits straight after one or two sentences, inside the first screen on a phone.
4. Body is short and text first: 16px/26px sans, at most two sentences before the button. Sign-in emails are now headline,
   one sentence, button, one small line (like Linear and Slack).
5. Fewer rules and sections: the round 2 page had 6 to 8 full-width rules plus a big "From the editor's desk" block. Now
   one masthead rule and one hairline above the footer. The digest's two-column grid is gone; drafts are a simple stacked
   list (red kicker, serif title), max 5, then "and N more".
6. Monster: 56px block became a 24px sign-off mark beside one line ("Your PR team at PRmonster"), part of the footer.
7. Images: only two small PNGs (logo and the little monster). With images off the logo's alt text renders as "PRmonster." in
   a serif and every word of the message is still there; the button is live text with a VML version for Outlook.
8. Preheader per email, under 90 characters, saying the useful thing (expiry, who it's for, the first draft's name).
9. Footer: one or two 12px grey lines, why you got it and "A StaUniverse product". No extra blocks.
10. Width 560px content (Linear's width) inside a 600px max, one flat newsprint background (#F5F3EF), no card or shadow, light only.
