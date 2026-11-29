---
title: Privacy
description: Twinscript has no server. What is sent to Google's Gemini API and to GitHub, and when; how the API key is stored on your computer.
---

# Privacy

Twinscript has no server. Audio and text go directly from your computer to Google's Gemini API with your own API key.
Everything else is stored on your computer, inside the app, and is not synced anywhere.

| What is sent | Where | When |
| --- | --- | --- |
| The audio you chose to capture, and the recognized text | Gemini API | While listening, for transcription and translation |
| The session's transcript (for questions, also its summaries and the earlier questions and answers) | Gemini API | When you make a summary or ask a question |
| The session's recording, or an audio file you import, deleted after the analysis | Gemini API (Files API) | When you label speakers, rebuild the transcript or import an audio file (the audio is kept on your computer as the session's recording, converted to 16 kHz mono) |
| A request for the number of the latest version; nothing about you or your sessions | GitHub | Desktop app, at most once a day, unless "Check for new versions" is off; and when you press "Check now" in the settings |

The API key is stored on your computer, encrypted by the operating system (the Keychain on macOS, DPAPI on Windows).
If the system cannot encrypt it, the key is not saved and the app asks for it again the next time. On macOS the
encryption key lives in the Keychain, in an item named "Twinscript Safe Storage". If macOS asks whether Twinscript may
use it, choose "Always Allow"; the app uses it only to read and save your API key.

For the live transcription, the key is sent only in a request header, to obtain a single-use, short-lived token for each
connection; the key is not placed in the connection's address. If Google's token service is unavailable, the app
connects with the key in the address instead for the rest of the session and logs a warning to the developer console.

- On Gemini's free tier, what you send is used to improve Google's products. Use a paid key for confidential meetings.
- Recording or transcribing other people may require their consent.
