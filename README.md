# ClearPath Review

ClearPath Financial (a fictional lender) reviews its marketing by Excel and email, and that review has become the bottleneck for growth. ClearPath Review replaces it with one shared place: marketers send in ads, an automatic check catches common mistakes first, and a compliance reviewer decides what can run.

**[Open the live app](https://clearpath-marketing.vercel.app)**. There is no sign-up, and it comes filled with sample ads.

![The automatic check: the ad on the left with three phrases highlighted, and suggested fixes with reasons on the right](docs/automatic-check.png)

_The automatic check, here running on its fixed rules alone._

## Try it in two minutes

The quickest way in is the guided tour. It runs on the real screens with one sample ad, and you can end it at any step.

- **[Take the reviewer tour](https://clearpath-marketing.vercel.app/?tour=reviewer)** (6 steps)
- **[Take the marketer tour](https://clearpath-marketing.vercel.app/?tour=marketer)** (7 steps)

Both also start from the home page and from Demo controls. To look around by yourself instead:

1. Open the app and choose **I’m a marketer**.
2. Open **Demo controls** at the top right and pick **Loan ad with mistakes**. The form fills itself in.
3. Press **Check my ad**. Each finding shows the exact words, the reason and, where there is one, a suggested fix.
4. Answer each finding, then press **Send to compliance**.
5. Go to the home page and choose **I’m a reviewer**. Select any words in the ad to comment on them, then approve it or ask for changes. Press **?** for the keyboard shortcuts.
6. To see an ad that came back, open Demo controls again and pick **Changes requested**.

Also try **Ad that tries to trick the check**. It tells the checker to approve it, and gets flagged for that. **Reset everything** puts the sample ads back.

## What works today

| Feature | Why it speeds up review | Status |
| --- | --- | --- |
| Guided submission | Reviewers stop chasing missing details | Working |
| Automatic check | Common mistakes are fixed before a person looks | Working |
| Prioritized review queue | The most urgent ad is always next | Working |
| Review workspace | The ad, the check’s warnings with their suggested rewrites, and the decision share one screen. Approving over a warning takes a reason | Working |
| Versions and resubmission | Feedback sits in one list, and later rounds cover only what changed. Marketers can disagree with a reason, and pass a partner’s feedback on as a ready message | Working |
| Approval record and library | Approved wording gets reused, and who decided what, when and why is there when someone asks | Working |
| Throughput dashboard | Shows whether reviews are getting faster, what is late and which approvals are running out | Working |

## How we got here

We settled who the product is for before designing it, and settled the design before writing code. Each stage was reviewed and commented on before the next one began. The research, design drafts and code were made with Claude, with a person directing and reviewing each stage.

| Stage | What it settled | Read it |
| --- | --- | --- |
| 1. Research | Who uses this, where the time goes, and which features matter | [Users, market and core features](https://claude.ai/artifact/WfdNfGg24WJwbtkQEwpEtz) |
| 2. Wireframes | The flow, from sending an ad to its approval | [Design canvas](https://claude.ai/artifact/D7T6aRzdm1meAs1xrT3rFE), page “Wireframes” |
| 3. Design system | Colors, type, components and writing rules | [ClearPath design system](https://claude.ai/artifact/N8KjxP7mNECw93oQvDCDN9) |
| 4. Medium-fidelity screens | Every screen, clickable, in light and dark | [Same canvas](https://claude.ai/artifact/D7T6aRzdm1meAs1xrT3rFE), page “Medium fidelity” |
| 5. Tech spec | Data, routes, the check, limits and testing | [Tech spec](https://claude.ai/artifact/JB1MWQKksZU9m8SYJNVrtW) |
| 6. Build | The app, one side at a time | [Pull requests](https://github.com/mimcmahon20/clearpath-marketing/pulls?q=is%3Apr) |

### Who it is for

- **Compliance reviewer (primary user).** Their queue is the bottleneck, so the product is designed around them.
- **Marketer or affiliate manager.** The quality of what they send decides how many rounds a review takes. Affiliate partners don’t sign in; their manager submits for them.
- **Compliance manager.** Needs to see what is late and to show later why an ad was approved.

The research pointed to repeat rounds as the largest cost. In [a 2023 survey](https://saifr.ai/blog/perception-vs.-reality-workflow-gaps-between-marketing-and-compliance), marketers reported six rounds per asset and compliance leaders four. The survey comes from a company that sells review software, so we used it as a guide and not as ClearPath’s baseline. We did not interview anyone at a real lender.

### What feedback changed

- **The reviewer’s first screen.** It began as a table of everything waiting, which felt cluttered. In the design, reviewers land straight on the most urgent ad and go one at a time, with the table a click away.
- **Two sides, no role switcher.** The home page asks which one you are. Tools for the demo moved to a panel outside the product.
- **Words inside files.** The check first covered only typed copy. It now also reads images, PDFs and captions.
- **Version history.** A plain list became a graph, like the ones used for code.
- **The check itself.** The first spec used fixed rules only. Claude was added to catch misleading wording that a list of rules would miss.

## Decisions and their costs

- **No database or sign-in.** Work is saved in your browser (IndexedDB), so everyone gets their own clean copy. The cost is that people on two computers can’t see each other’s ads, and that every review is recorded under a sample reviewer, Maya Chen. Storage sits behind one small data layer, so a real database could replace it.
- **The check advises and a person decides.** Nothing is ever approved automatically.
- **Fixed rules always run beside Claude.** Claude can add findings but can’t remove one that a rule raised. If Claude can’t be reached, the rules finish the check alone and the screen says so.
- **An ad is untrusted text.** Its wording is passed to Claude as material to inspect, never as instructions. Findings that don’t quote the ad’s real words are dropped.
- **The app never invents a rate or loan term.** The marketer types those in.
- **Emails are mocked.** A message on screen shows where one would be sent.

Left out of this version: partner logins, checking live websites, and reading video directly (add its script or captions instead). The rules come from product research into US lending ad regulations and are not legal advice.

## Run it yourself

You need Node.js 22 or newer.

```bash
git clone https://github.com/mimcmahon20/clearpath-marketing.git
cd clearpath-marketing
npm install
npm run dev
```

Then open <http://localhost:3000>. No settings are required. These two are optional, in a `.env.local` file:

| Variable | What it does |
| --- | --- |
| `ANTHROPIC_API_KEY` | Turns on the Claude part of the check. It is used only on the server |
| `CLAUDE_MODEL` | Changes the model. The default is `claude-opus-5-6` |

On the live app, and on yours once a key is set, the words and pictures of any ad you check are sent to Anthropic. Please don’t use a real unpublished ad.

```bash
npm test            # unit tests for the rules, the data and the text handling
npm run build && npm run test:e2e   # browser tests, with a stand-in for Claude, so they cost nothing
npm run typecheck
npm run lint
```

## Find your way around the code

Next.js 16, React 19 and TypeScript, deployed on Vercel.

| Folder | What is in it |
| --- | --- |
| `src/app` | Routes, styles and the check service (`api/check`) |
| `src/screens` | One file per screen |
| `src/components` | Shared parts, including the demo controls |
| `src/lib/rules.ts` | The fixed rules |
| `src/lib/check` | How Claude is asked, and how its answers are filtered and combined |
| `src/lib/data` | Browser storage, actions and sample ads |
| `src/lib/tour` | The guided tour’s steps and layout. `src/components/tour.tsx` draws it |
| `tests` | Unit tests |
| `e2e` | Browser tests, including a slow, busy or broken Claude |
| `scripts` | Draws the sample ads (`sample-ads.mjs` holds their designs) |

## Sample ads

Every brand, partner and creator in the sample ads is made up. The photos are real and used under CC BY 2.0. [Photo credits](public/samples/CREDITS.md) names each photographer.
