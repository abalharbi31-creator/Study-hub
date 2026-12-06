# Study Hub

Arabic-first study workspace built as a static website, without paid API dependencies.

## Features

Source-linked chapters, explanations, terms, formulas, examples, comparison tables, flashcards, configurable quizzes, exact 20-MCQ/20-true-false ECON211 simulation, answer explanations, mistake review, progress, editable calendar, focus timer, educational calculators, content editing and JSON import/export.

Content and progress live in IndexedDB on the learner's device. Version-one localStorage data is migrated without removing the original. Updates merge by stable IDs, preserve progress, and retain explicitly edited chapters. Backups are downloaded directly from the browser. Reminders work while the page is open; they do not claim background delivery or synchronize with external automation acknowledgements.

## Private course content

The public repository contains the application and an AES-GCM encrypted course bundle. The access key is supplied in a private URL fragment and removed from the address bar after opening. It is never stored in the public source. Original source files are referenced through the learner's authorized file links. Do not commit plaintext course packs, student records or access keys.

## Development

Serve this directory with any static HTTP server. JavaScript modules require HTTP(S). No build step is required. Tests use Node's built-in test runner and optional Playwright for interface verification. The service worker caches only the application shell; downloaded course content is stored separately in IndexedDB.

Educational calculations assume explicitly stated input conventions. Generated practice questions are study aids, not claims about future examination questions. Source limitations and corrections are recorded within each chapter.

## References for platform APIs

- [Web Crypto AES-GCM decryption](https://developer.mozilla.org/en-US/docs/Web/API/SubtleCrypto/decrypt)
- [IndexedDB API](https://developer.mozilla.org/en-US/docs/Web/API/IndexedDB_API)
- [Notifications API](https://developer.mozilla.org/en-US/docs/Web/API/Notifications_API)
