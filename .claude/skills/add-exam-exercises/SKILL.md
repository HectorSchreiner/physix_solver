---
name: add-exam-exercises
description: Use when adding old DTU exam questions to a topic for practice, or when an issue asks for exam exercises. Exam text is copyrighted, so exercises live only in a local, git-ignored file.
---

# Add exam exercises (local only)

Exam questions are DTU's copyrighted text. They are **never committed**. Each contributor keeps
them in `backend/physix/content/topics/local/<topic-id>.exercises.yaml` (git-ignored); the app
loads the file if it exists and shows the exercises under the topic.

## Steps

1. Get the exam PDFs and answer keys yourself from DTU Learn (10060 → Exam → Old exam sets, and
   Exam preparation). Put them in `docs/exam_sets/` (git-ignored).
2. Find questions for your topic: `pdftotext -layout "<file>.pdf" - | less`, search for keywords.
3. Write each question in the local file (format below), in Danish, with every number needed.
4. **Derive the answer** with the app (`physix.calc.solve` / the task solver) or SymPy, then compare
   with the official answer key. Only write `answer` when both agree, or when there is no key and
   your derivation is unambiguous (say so in a YAML comment). Otherwise leave `answer` out.
5. Write a short `explanation` with the key steps and numbers.
6. Restart the app and try the exercise: wrong option → red, right option → green + solution.
7. Run `git status`: the file must not appear. If it does, stop and fix `.gitignore`.

## Format

```yaml
exercises:
  - id: kog-vand                 # unique, kebab-case
    title: Kog vand på et gasblus
    type: single                 # or multi
    text: >-
      Du vil koge 2,3 L vand på et gasblus, der leverer 1,5 kW. …
    note: Optional hint shown under the text.
    answer: [G]
    explanation: >-
      $m = \rho V = 2{,}3$ kg … $t = Q/P = 546$ s $= 9{,}1$ min.
    options:
      A: 7,1 min
      B: 4,3 min
```

Do not mention the exam set or year in `title` or `text` (the UI shows no exam references).
