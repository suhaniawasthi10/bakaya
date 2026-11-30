# Bakaya · बकाया

Turn a garment supplier’s account of unpaid deliveries into a checked ledger, a recovery estimate and a buyer-specific demand notice. The interface accepts typed English, Roman Hinglish and Devanagari. It also accepts dictation into the story box.

## Run

From the repo root with Docker and the Compose plugin running:

```sh
docker compose up --build
```

Open [Bakaya on localhost](http://localhost:8080). The first build needs access to the nginx Alpine image. Once served, the typed flow uses only the static files from this origin. There are no keys, npm packages, application server, stored stories or analytics. Refreshing clears the session.

Run the built-in tests with Node.js 22.7+ (tested with Node 24):

```sh
node --test
```

## Three-minute demo

1. Open the app in Chrome. Set the as-of date to **30 November 2026**. Answer all three eligibility questions Yes for the sample supplier.
2. Dictate the sample in the story box with Wispr Flow. Select the language in Flow (Hinglish uses Roman script) and set **Auto Cleanup to None** for the demo. “Bol kar likho” uses the browser recogniser instead. Select the app’s speech language before starting. Mic access and browser recognition service availability depend on the device. Typing and both sample buttons work with microphone permission denied.
3. Choose **Banao**. The first buyer mentions a promise after Diwali. Confirm **No written terms** if that is accurate. Gupta’s 30 days are explicit, and Kapoor explicitly says nothing was written. For the clarification demo, replace “14 July” with “kal”, parse, and use the exact date field or **Speak command** → “date 14 July”. The two relative-date buttons count from the displayed as-of date.
4. Read back the selected row and say “sahi”, “galat” or “agla” using **Speak command**. Focusing any editable cell selects that row. Editing the ledger updates the estimate. Recheck the three dates and day counts below.
5. Select a buyer, review the English or Hindi draft and show Copy or Download .txt. Draft edits persist when switching buyers. Changing the story, ledger, assumptions or eligibility regenerates the estimates and drafts.

| Buyer | Principal | Due in 2026 | Days overdue |
| --- | ---: | --- | ---: |
| Sharma Garments | ₹85,000 | 29 July | 124 |
| Gupta Traders | ₹1,20,000 | 3 October | 58 |
| Kapoor Exports | ₹95,000 | 5 October | 56 |

Both samples give ₹3,00,000 principal. Sharma’s estimated interest at the default rate is ₹4,993.90.

## Assumptions

- The gate is a supplier self-check. Verify registration timing and eligibility for each supply. These sample stories describe unpaid principal in full. The prototype models a single delivery per row. Demand drafts include only overdue rows for the selected buyer.
- Delivery means acceptance unless a written objection was made within 15 days and subsequently resolved. Enter the resolution date manually. A still-open objection needs separate review before estimating a claim.
- Default date year is 2026. Dates are calculated at UTC midnight. The initial as-of date is today in India. The date supplied in the story must be the delivery date. Relative delivery dates, missing facts and ambiguous matches require review. The parser recognises supported patterns. Review the transcript against every row.
- Confirm a missing written term before proceeding. Under the statutory estimate the due date is acceptance plus 15 days without written terms, or the agreed term capped at 45. A verbal promise does not move the due date. Sections 15 and 16 specify the payment obligation and interest with monthly rests. [India Code, MSMED Act](https://www.indiacode.nic.in/bitstream/123456789/19412/1/msme_act_2006.pdf)
- The editable October bank rate is 5.75%. At the default value, the annual statutory rate is 17.25%. The demo applies one rate throughout. RBI’s October table records a move from 5.50% to 5.75% during the sample period. **VERIFY** the relevant historical rates and legal treatment of rate changes before using a real notice. [RBI Weekly Statistical Supplement, 16 October 2026](https://www.rbi.org.in/Scripts/WSSView.aspx?Id=28777)
- Statutory interest uses elapsed time from due date + 1 to the selected as-of date at its start. On the interest start date the displayed overdue count is one and zero full interest days have elapsed. Compound on monthly anniversaries, clamp to month-end for shorter months, and apply simple interest on the compounded balance for remaining days at annual rate / 12 / 30. Round each row to paise, then sum. This is the specified prototype convention. **VERIFY** the convention for a filing.
- If a gate answer is No, enter the contractual due date explicitly. Only simple annual contract interest (actual days / 365) applies, default zero. Contract drafts omit statutory recovery language.
- New delayed-payment filings use the MSME ODR portal. **VERIFY** eligibility, unresolved objections and applicable amendment commencement provisions before sending a real notice. [MSME ODR portal](https://odr.msme.gov.in/) · [Ministry summary of the 2026 amendment](https://www.pib.gov.in/PressReleasePage.aspx?PRID=2297792)
- Browser dictation may use the browser vendor’s network speech service after the user starts it. Speech synthesis uses voices provided by the device. Wispr Flow is optional. The app itself makes no external requests.
- MIT license. The optional live deployment requires a public repository and hosting destination.

Draft for your review. Not legal advice.
