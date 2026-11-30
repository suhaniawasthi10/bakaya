# CONTEXT: read this first, then read build.md

Written Monday 30 November 2026, 11:12 am IST. The submission deadline is TONIGHT, 11:59 pm IST. About 12 hours 45 minutes were left when this was written. There is no second chance: the team can submit only once.

## 1. The hackathon

- Name: India Runs on Voice, by Scaler x Wispr Flow. This is Round 2, last day.
- Judges are from Wispr Flow and Scaler.
- The brief: "Build a working voice-first prototype for India. One core flow that works end to end. Not a full product." The main task must be done by speaking. Pick something people in India do today by typing, tapping or filling forms, and make it work by voice.
- Pick ONE theme: public infrastructure and civic services; healthcare access; inclusive education; livelihoods and small business; everyday access for all (elders, disabilities).
- OUR THEME: livelihoods and small business.
- Team: two people, plus Codex writing the code. Goal: rank in the top 1000. A flow that works perfectly end to end beats an ambitious one that breaks.

## 2. What we must submit (one submission per team, by 30 Nov 11:59 pm IST)

1. Code on GitHub. Public. It must start without any secret keys.
2. YouTube demo. Public or unlisted. Maximum 3 minutes. It must show the product working, with the whole core flow live.
3. Pitch deck, PDF. It must cover: the problem; our users (and how many); what the product depends on (and what happens if that gets costly or stops); our launch plan.
4. Live link. OPTIONAL. A small bonus if it works.

Hard gates. Failing any one means the submission is dead:
- Public GitHub repo with a docker-compose.yml. One command starts it: `docker compose up --build`.
- The main screen loads with NO secret keys. A feature that needs a key may show "key not set".
- At least 300 lines of our own code.
- Demo video of 3 minutes or less, core flow working live.
- PDF deck with the four parts above.

## 3. Wispr Flow facts (settled, do not re-research)

- Wispr Flow is dictation software. It types cleaned-up text into any text box. It does not talk back, keep state, run timers or understand tasks.
- Our app owns everything else: structure, checks, read-back (browser text-to-speech), short voice commands (browser speech recognition) and the output.
- One language per dictation. Hindi is among its strongest. Marathi is weaker. Hinglish must be selected manually and comes out in Roman script. It needs internet.
- Desktop has an "Auto Cleanup" level (None, Light, Medium, High). Flow also resolves self-corrections itself. For the demo set cleanup to None so our app sees what was said.
- Wispr Flow also has a dictation API and an MCP server. We do NOT use either. The MCP server only reads the user's Flow notes and meetings. The API needs a key.
- So our app has a plain text box. The user dictates into it with Wispr Flow. Typed input and browser speech recognition are fallbacks.

## 4. What we are making: "Bakaya" (Hindi: dues)

One user: Meena, who owns a small garment unit and is registered as a micro enterprise on Udyam. Three buyers have not paid her for weeks. She does not know the exact day each payment legally became due, or what interest she can claim.

The one core flow:
1. She answers three gate questions (Udyam registered? registered before the first supply? micro or small, not medium?).
2. She speaks one messy story about her unpaid buyers, into the story box. Example: "Sharma Garments ko 14 July ko 85 hazaar ka maal bheja tha, bole Diwali ke baad denge..."
3. The app turns it into an invoice table: buyer, amount, delivery date, written credit days.
4. It asks aloud for anything missing or ambiguous (for example "kal" means both yesterday and tomorrow in Hindi). It reads each row back. She corrects by voice or by editing.
5. It computes the legal due date and interest for each buyer, and the total.
6. It drafts a demand notice for her to review, and a short Hindi WhatsApp version.

Why voice (be honest in the deck and the video):
- Best existing options: a lawyer or CA notice, or an English portal. Both cost time or money, and both start from clean invoices.
- What is still hard after using them: her dates, promises and excuses come out as a story, not as a form. Buyers' promises ("Diwali ke baad") do not change the legal due date. She does not know that.
- Voice lets her say it the way she would tell a friend. The app does the structuring, checks and maths.
- Known weakness: an invoice already holds dates and amounts. Our edge is the spoken promises, the legal due-date logic, and the ready notice.

Do not pitch this as bookkeeping or billing. It is recovery of overdue payments: a rights notice.

## 5. The legal rules the app uses (sources at the end)

- A micro or small supplier with Udyam registration is protected. Medium enterprises are NOT. Registration should come before the supply. If the answers say she is not covered, the app must say so and not apply the statutory rules.
- Day of acceptance = day of delivery. If the buyer objects in writing within 15 days, acceptance is the day the supplier removes the objection. If no written objection within 15 days, delivery counts as deemed acceptance.
- Due date: with a written credit term, the agreed date, but never later than 45 days from acceptance. With no written term, 15 days from acceptance. It counts from delivery, NOT from the invoice date.
- Interest: compound interest with monthly rests at three times the RBI bank rate, from the day after the due date.
- RBI bank rate: 5.75% (October 2026). So 17.25% a year. Treat as an editable field. VERIFY on rbi.org.in before the demo.
- An MSMED amendment got assent on 13 August 2026. It reportedly leaves the 15 and 45 day limits unchanged. Other effects: VERIFY.
- New delayed-payment cases are filed on the MSME ODR portal (odr.msme.gov.in), not the old Samadhaan portal, since 15 October 2025.
- Show on screen: "Draft for your review. Not legal advice."

## 6. Demo (3 minutes) and deck outline

Demo, all in Chrome, screen recorded, uploaded to YouTube as unlisted:
1. 0:00 to 0:20. Problem in one sentence, then the gate screen.
2. 0:20 to 1:10. Dictate the sample story with Wispr Flow into the box. The table fills.
3. 1:10 to 1:50. The app asks about a missing date or a "kal". Read-back. Fix one wrong date by voice.
4. 1:50 to 2:30. Results: due dates, days overdue, interest, total. Then the demand notice.
5. 2:30 to 3:00. Typed fallback shown in two seconds, then closing line.

Deck, five slides or fewer: problem; users and count (unknown, VERIFY on the Udyam portal; do not invent); what we depend on (Wispr Flow optional, browser speech, RBI bank rate as an editable field, the MSMED Act) and what happens if it gets costly or stops (typed input always works, rate editable); launch plan (write something small and honest); one demo screenshot.

## 7. Never do

No backend. No accounts. No external APIs. No OCR. No CDN links. No analytics. Nothing that needs a key to load the main screen. No invented statistics. Mark anything unverified as VERIFY.

## Sources

- MSMED Act sections 15 and 16 explained: https://taxguru.in/?p=1088754 and https://taxguru.in/?p=1100917
- Acceptance and deemed acceptance, section 2(b): https://www.taxclue.in/blog/section-2-msmed-act-2006-appointed-day-acceptance-and-deemed-acceptance
- The Act: https://PRSINDIA.org/files/bills_acts/acts_parliament/2006/the-micro-small-and-medium-enterprises-development-act-2006.pdf
- RBI current rates: https://www.rbi.org.in/
- ODR portal change: https://aranlaw.in/blog/msme/msme-samadhan-case-procedure