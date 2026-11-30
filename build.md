# BUILD: how to build Bakaya. Read context.md first.

The goal is a prototype that works perfectly end to end, tonight. Keep it small. If something is not specified here, make the simplest choice and write it in the README under "Assumptions".

## Stack (decided, do not change)

- Vanilla JavaScript (ES modules). HTML and CSS. No framework. No build step. No npm dependencies.
- nginx:alpine in Docker serves the `public/` folder. No backend.
- Tests: `node --test` (built in). No test libraries.
- Why JavaScript: the browser speech APIs are JavaScript, all the logic is date maths and text rules, and a static site can be put on free hosting for the optional live link.
- Date maths: use UTC dates only (Date.UTC) so time zones never shift a day.

## Repo layout

```
public/
  index.html
  style.css
  app.js        # UI wiring
  parser.js     # story text to rows
  calc.js       # due dates and interest
  voice.js      # speech recognition and speech synthesis
  notice.js     # demand notice text
tests/
  calc.test.js
  parser.test.js
Dockerfile
docker-compose.yml
README.md
LICENSE
```

Docker: `docker compose up --build` serves http://localhost:8080. At least 300 lines of our own code (aim for 600 or more across public/ and tests/).

## Screens (one page, big fonts, works on a phone)

1. Gate. Three yes/no buttons: Udyam registered? Registered BEFORE the first supply? Micro or small (not medium)? If any answer is no, show a red banner: "MSMED rules may not apply. Showing contract interest only." Statutory interest turns off. A "contract interest %" field appears (default 0, editable).
2. Story. A big text box (id="story"). Buttons: "Bol kar likho" (speech recognition, language hi-IN with an en-IN switch, appends the transcript), "Sample story" (fills the sample below), "Banao" (parse). A hint: "Or dictate with Wispr Flow into this box." If speech recognition is unavailable, show "Use Chrome, or type." Also an "As-of date" field, default today, editable. The demo must be reproducible.
3. Review table, editable cells: buyer, amount, delivery date, written credit days (blank or 1 to 45), objection-resolved date (optional). Red cells for missing or doubtful values. Buttons: "Read back" (speechSynthesis, hi-IN, one row at a time, then asks "Sahi hai?"), "Sahi", "Galat". Spoken row commands, rule-based: "sahi", "galat", "agla", "date 13 October", "rakam 90 hazaar".
4. Results. Per row: acceptance date, due date, interest start, days overdue, interest. Totals: principal, interest, total claim. A spoken summary by text-to-speech.
5. Notice. An editable English draft plus a short Hindi WhatsApp version. Placeholders [Udyam No.] and [Name]. Cites Sections 15 and 16 of the MSMED Act. Demands payment within 15 days. Says she may file on the MSME ODR portal (odr.msme.gov.in) if unpaid. Footer: "Draft for your review. Not legal advice." Buttons: Copy, Download .txt.
6. Assumptions panel (collapsed): bank rate source and date, month-count convention, "buyer promises do not change the due date".

An optional "AI cleanup" button is shown DISABLED with the text "key not set". No network call happens when the page loads.

## Parser rules (pure functions, unit tested, Roman Hinglish AND Devanagari)

- Split the story into entries at sentence ends (। . newline). Also split at " aur " when the next part has a new buyer. Buyer = the text before " ko " or " se ".
- Amount: digits, ₹, commas, "hazaar / hajar / हज़ार", "lakh / लाख", "k". "1 lakh 20 hazaar" = 120000.
- Date: "12 September", "12 Sep", "12/09", "12-09-2026", Hindi month names in Roman. Default year 2026.
- Written terms: a number of days ("30 din") together with "likha / likhit / written" gives written_days. "koi likha nahi", "zubani", "no written terms" gives blank.
- NEVER guess a missing field. Mark it red and ask aloud (for example "Sharma ka maal kab gaya?").
- Relative words "kal", "parso", "pichhle hafte": do not resolve. Ask: "'kal' ka matlab beeta hua kal ya aane wala kal?" with two buttons.
- Flag for confirmation: amount under 1000 or over 10 lakh; a date in the future or more than 2 years old; an empty buyer.
- Buyer promises ("Diwali ke baad dunga") are shown in the row notes but NEVER change the due date. Say so on screen.

## Calc rules (pure functions)

- acceptance = delivery date, or the objection-resolved date if given.
- due = acceptance + min(written_days, 45) days if written_days is given; otherwise acceptance + 15 days.
- interest starts at due + 1. Days overdue = as-of date minus due date, never below 0.
- Statutory rate = 3 x BANK_RATE, monthly rests. BANK_RATE = 5.75 (RBI, Oct 2026), an editable field labelled "verify at rbi.org.in".
- Interest: compound monthly for each whole calendar month since the interest start date. For leftover days, simple interest at the monthly rate on the compounded amount, using 30 days per month. Write this convention on screen.
- If the gate says the rules may not apply: statutory interest is 0 and only the contract-interest field applies.

## Sample story and expected values (use as test fixtures)

"Mere teen buyers ne paisa nahi diya. Sharma Garments ko 14 July ko 85 hazaar ka maal bheja tha, bole Diwali ke baad denge. Gupta Traders ko 3 September ko 1 lakh 20 hazaar ka, usme likha tha 30 din. Kapoor Exports ko 20 September ko 95 hazaar ka maal gaya, koi likha nahi, bole agle hafte denge."

As-of 30 November 2026:
- Sharma Garments: 85000, delivered 14 Jul 2026, no written terms. Due 29 Jul 2026. Days overdue 124. Four whole months of interest from 30 Jul. Approx interest 4,994 (sanity check only).
- Gupta Traders: 120000, delivered 3 Sep 2026, written 30 days. Due 3 Oct 2026. Days overdue 58.
- Kapoor Exports: 95000, delivered 20 Sep 2026, no written terms. Due 5 Oct 2026. Days overdue 56.
- Total principal: 300000.

Required tests: no written term gives 15 days; written 30 gives 30; written 60 is capped to 45; an objection date moves acceptance; not overdue gives 0 interest; gate off gives no statutory interest; parser reads "1 lakh 20 hazaar" and "₹85,000" and "85 hazaar"; parser flags "kal" and missing dates instead of guessing.

## Build order (commit after each step; cut from the bottom if behind)

1. calc.js plus tests.
2. parser.js plus tests.
3. Review table, results and notice (works fully with typed input).
4. Voice: speech recognition into the box, read-back, row commands.
5. Dockerfile, docker-compose.yml, README (run command, assumptions, tip: set Wispr Flow Auto Cleanup to None for demos), LICENSE.
6. Polish: big fonts, mobile layout, clear error messages.
7. OPTIONAL, only when everything above is finished and tested: deploy `public/` to GitHub Pages for the bonus live link. It must work without keys. Speech recognition needs https, which Pages gives.

Cut first if short of time: Devanagari numerals, spoken row commands, the Hindi WhatsApp text, the live link.

## Definition of done

- `docker compose up --build` works on a clean machine. All tests pass with `node --test`.
- The sample story, typed or dictated, produces the expected table and numbers above.
- The main screen loads with no keys and no network calls.
- The README has the run command, the assumptions and the demo steps.
- Report to the team: what works, what is cut, and any VERIFY items.