# Consent template for the Outbreak Ripple learning study

> **Status: TEMPLATE, needs IEC review.** This text has not been reviewed or approved by any
> Institutional Ethics Committee (IEC). It must not be used to collect study data until the
> principal investigator has adapted it, obtained IEC approval, and replaced the in-app text
> in `content/study/study.json` with the approved wording (and raised `consent_version`).
> Ethics approval and the final consent text are the owner's responsibility (SDD section 8).

Placeholders in square brackets must be filled in by the investigators. Nothing here is a
real approval number, institution or person.

## Participant information sheet

**Title of the study:** [title as approved by the IEC]

**Principal investigator:** [name, designation, department, institution]

**IEC approval reference:** [to be filled in after approval]

### What is this study about?
We want to find out whether playing a simulation game about a fictional district helps
MBBS students learn community medicine concepts, compared with [comparison arm, for
example standard teaching], and how students find the game to use.

### What will I be asked to do?
1. Read this sheet and decide whether to take part.
2. If you agree, answer a short multiple-choice quiz (about 10 questions).
3. Play one round of the game (six decision turns, about 15 to 20 minutes).
4. Answer a second short quiz (about 10 questions) and a few questions about the game.
5. Save the export file and give it to the investigator in the way they explain.

Total time: about 30 to 40 minutes.

### Is taking part voluntary?
Yes. You may refuse, or stop at any time, without giving a reason. Refusing or stopping will
not affect your marks, attendance, assessment or relationship with your teachers.
[Describe how the study avoids pressure from teachers who also assess the students.]

### What information is collected?
- A random participant code made by the app. It is not made from your name, roll number,
  phone or anything you type.
- Optional: your MBBS phase and batch, as broad categories (you may choose "Prefer not to say").
- Your quiz answers, your answers to the questions about the game, the cards you played,
  your game scores and which concept cards you opened.

The app does **not** collect your name, roll number, phone number, e-mail address, location,
photos or device details, and it makes **no** network connection. Everything stays on the
device until you save the export file yourself.

### Who will see my data?
Only the investigators, and only if you hand over the export file. [Describe storage,
access, retention period and destruction of the files.] Results will be reported for groups
only. An anonymous dataset may be shared publicly [state this only if the IEC approves it].

### Risks and benefits
There are no known physical risks. Some students may find the quizzes stressful; they do not
count towards any assessment. You may learn something about community medicine. The game is
a teaching simulation of a fictional district; it is not clinical advice and does not
predict real outbreaks.

### Withdrawal
If you change your mind after handing over your file, tell the investigator your
participant code [explain until when withdrawal is possible] and your data will be removed.
Keep your code if you might want to withdraw.

### Contacts
- Principal investigator: [name, phone, e-mail]
- Member secretary, IEC: [name, phone, e-mail]

## Consent statement (shown in the app before the first quiz)

- I have read the information above (or it has been explained to me) and I have had the
  chance to ask questions.
- I understand that taking part is voluntary and that I can stop at any time.
- I understand that no name or contact detail is collected and that only the file I choose
  to hand over is shared.
- I agree to take part.

Because no names are collected, consent is recorded in the app by ticking the agreement box
and is not signed. [The IEC may require a different procedure, for example a separate signed
consent form kept apart from the data; describe it here if so.]

## Notes for the investigators

- The in-app wording lives in `content/study/study.json` (`consent_paragraphs`,
  `agree_label`). Change `consent_version` whenever the wording changes; it is written into
  every export.
- Study mode is off by default. Turn it on per device in Settings only for approved sessions.
- Quiz items in `content/quizzes/` are drafts written by an AI agent (`status: "draft"`) and
  must be reviewed before use. The usability questions are also drafts and are not a
  validated instrument.
