# Bakaya · बकाया

Turn a garment supplier’s account of unpaid deliveries into a checked ledger, a recovery estimate and a buyer-specific demand notice. The interface accepts typed English, Roman Hinglish and Devanagari. It also accepts dictation into the story box.

## Run

From the repo root with Docker and the Compose plugin running:

```sh
docker compose up --build
```

Open [Bakaya on localhost](http://localhost:8080). The first build needs access to the nginx Alpine image. Once served, the typed flow uses only the static files from this origin. The main screen and ledger require zero keys. The site uses vanilla JavaScript and a static nginx container. Refreshing clears the session.

Run the built-in tests with Node.js 22.7+ (tested with Node 24):

```sh
node --test
```

## Choose your voice input

**Wispr Flow desktop** is selected on first load. With Flow running, select **Dictate with Flow** and hold your configured Flow shortcut while telling the story. Choose **Banao** to start the voice review. For silent typed review, uncheck **Start voice review when I choose Banao**. Bakaya focuses the answer box before it speaks each question. Dictate the answer with the same Flow shortcut, then press Enter or **Use answer**. This mode works with the desktop subscription. Text can also be entered manually.

**Wispr Flow API** records inside Bakaya. The story, row commands and guided replies each go to the official client transcription endpoint as mono 16 kHz PCM WAV. Choose **Finish recording** after the story. Short answers finish after a pause. Speech playback uses the device. Only recordings made in API mode are sent to Wispr by the app. A rejected or expired credential displays an error and you can change input modes.

API access requires an approved Wispr developer organization. For a local Mac demo with an authorized organization key, run these lines in zsh. The hidden prompt keeps the key out of shell history. The helper places a one-hour client token on the clipboard.

```zsh
read -rs 'WISPR_API_KEY?Wispr organization API key: '
WISPR_API_KEY="$WISPR_API_KEY" node scripts/wispr-token.mjs | pbcopy
unset WISPR_API_KEY
```

Select **Wispr Flow API**, paste the client token, choose a language, then **Record with Wispr**. The token stays in the tab's memory. Reloading or switching providers clears it. The credential owner covers API use. [Developer access](https://api-docs.wisprflow.ai/quickstart) · [Client authentication](https://api-docs.wisprflow.ai/client_side_auth_basics) · [Transcription](https://api-docs.wisprflow.ai/client_api_transcribe)

**Browser microphone** runs the original browser speech recognition flow. Wait for **Listening** and speak directly. Typed input, samples and edits are available in every mode.

## Three-minute demo

1. Open the app in Chrome. Set the as-of date to **30 November 2026**. Answer all three eligibility questions Yes for the sample supplier.
2. Dictate the sample in the story box with Wispr Flow. Select the language in Flow (Hinglish uses Roman script) and set **Auto Cleanup to None** for the demo. “Bol kar likho” uses the browser recogniser instead. Select the app’s speech language before starting. Mic access and browser recognition service availability depend on the device. Typing and both sample buttons work with microphone permission denied.
3. Choose **Banao**. The first buyer mentions a promise after Diwali. Confirm **No written terms** if that is accurate. Gupta’s 30 days are explicit, and Kapoor explicitly says nothing was written. For the clarification demo, replace “14 July” with “kal”, parse, and use the exact date field or **Speak command** → “date 14 July”. The two relative-date buttons count from the displayed as-of date.
4. Choose **Read back** to hear the selected row, then answer “sahi” or “galat”. Use **Speak command** for “agla” or a separate correction. Focusing any editable cell selects that row. Editing the ledger updates the estimate. Recheck the three dates and day counts below.
5. Select a buyer, review the English or Hindi draft and show Copy or Download .txt. Draft edits persist when switching buyers or reconciling another buyer. Pressing Banao again keeps your corrections, confirmed payments and draft edits. When you change the story, choose **Return to reviewed story** to recover that work or **Replace reviewed ledger** to start fresh. This state lasts for the current page session. A change affecting the selected buyer’s generated notice regenerates that draft.

| Buyer | Principal | Due in 2026 | Days overdue |
| --- | ---: | --- | ---: |
| Sharma Garments | ₹85,000 | 29 July | 124 |
| Gupta Traders | ₹1,20,000 | 3 October | 58 |
| Kapoor Exports | ₹95,000 | 5 October | 56 |

Both samples give ₹3,00,000 principal. Sharma’s estimated interest at the default rate is ₹4,993.90.

## Try a part payment

Dictate “Sharma Garments ko 14 July ko 85 hazaar ka maal gaya, koi likha nahi. Bees hazaar mil gaye. Gupta Traders ko 3 September ko 35 hazaar ka maal gaya, koi likha nahi.” Choose **Banao** to start the voice review. For silent typed review, uncheck **Start voice review when I choose Banao**. In desktop Flow mode, dictate “yes” or “haan” into the focused reply box and choose Use answer. With either microphone provider, answer aloud when listening starts. Bakaya reads back ₹65,000 remaining. Say “10 August” when asked when it arrived, then “yes” to hear the current draft. Hindi reads the WhatsApp draft and English reads the letter. The review moves to Gupta automatically. For a second run, select **Unsure / another bill** for the payment, select Sharma and start voice review again. Say “pata nahi” at the allocation question to hear Sharma’s hold and continue to Gupta.

For a quick Hindi playback check, select **हिन्दी नमूना**, choose हिन्दी and press **Banao**. This is a Flow-formatted story with an ambiguous receipt. Answer “एक” for the ₹85,000 bill, then “दस अगस्त” for the receipt date.

Review starts at the selected delivery. One unclear or silent answer repeats the question once. Another pauses on that row. For a named buyer, guided review asks for a missing invoice amount, delivery date and written credit terms one at a time. Use the reply box in desktop mode or wait for Listening in microphone mode. Missing buyer names and unusual values still require an on-screen check. **Stop listening**, Escape, switching tabs or editing a field ends the session. Read back, Speak command and typed controls remain available. A real-device microphone and playback rehearsal is needed before recording.

## Assumptions

- The Round 2 estimate supports one payment against principal per delivery. A reported receipt always needs explicit allocation to the bill. Confirm its amount and date. Several receipts on one delivery require reconciliation and hold that buyer. The review’s **Record a payment** control also allows manual entry.
- An estimate before the receipt date uses the original principal. From the receipt date onward, the outstanding portion accrues to the as-of date and the repaid portion earns estimated interest only up to receipt. Both use the original interest start. This prototype convention assumes a payment against principal. Verify allocation and interest treatment before sending a notice.

- The gate is a supplier self-check. Verify registration timing and eligibility for each supply. These sample stories describe unpaid principal in full. The prototype models a single delivery per row. Demand drafts include only overdue rows for the selected buyer.
- Delivery means acceptance unless a written objection was made within 15 days and subsequently resolved. Enter the resolution date manually. A still-open objection needs separate review before estimating a claim.
- Default date year is 2026. Dates are calculated at UTC midnight. The initial as-of date is today in India. The date supplied in the story must be the delivery date. Relative delivery dates, missing facts and ambiguous matches require review. The parser recognises supported patterns. Review the transcript against every row.
- Confirm a missing written term before proceeding. Under the statutory estimate the due date is acceptance plus 15 days without written terms, or the agreed term capped at 45. A verbal promise does not move the due date. Sections 15 and 16 specify the payment obligation and interest with monthly rests. [India Code, MSMED Act](https://www.indiacode.nic.in/bitstream/123456789/19412/1/msme_act_2006.pdf)
- The editable October bank rate is 5.75%. At the default value, the annual statutory rate is 17.25%. The demo applies one rate throughout. RBI’s October table records a move from 5.50% to 5.75% during the sample period. **VERIFY** the relevant historical rates and legal treatment of rate changes before using a real notice. [RBI Weekly Statistical Supplement, 16 October 2026](https://www.rbi.org.in/Scripts/WSSView.aspx?Id=28777)
- Statutory interest uses elapsed time from due date + 1 to the selected as-of date at its start. On the interest start date the displayed overdue count is one and zero full interest days have elapsed. Compound on monthly anniversaries, clamp to month-end for shorter months, and apply simple interest on the compounded balance for remaining days at annual rate / 12 / 30. Round each row to paise, then sum. This is the specified prototype convention. **VERIFY** the convention for a filing.
- If a gate answer is No, enter the contractual due date explicitly. Only simple annual contract interest (actual days / 365) applies, default zero. Contract drafts omit statutory recovery language.
- New delayed-payment filings use the MSME ODR portal. **VERIFY** eligibility, unresolved objections and applicable amendment commencement provisions before sending a real notice. [MSME ODR portal](https://odr.msme.gov.in/) · [Ministry summary of the 2026 amendment](https://www.pib.gov.in/PressReleasePage.aspx?PRID=2297792)
- Browser dictation may use the browser vendor’s network speech service after the user starts it. Speech synthesis uses voices provided by the device. Wispr Flow is optional. Direct requests to Wispr start only during API dictation.
- MIT license. The optional live deployment requires a public repository and hosting destination.

Draft for your review. Not legal advice.
