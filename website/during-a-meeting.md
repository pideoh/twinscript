---
title: During a meeting
description: Choosing the languages and the audio input, captions on top of other apps, reading translations aloud, shortcuts, and terms and corrections.
---

# During a meeting

Everything about listening is in the bar at the bottom of the window, the same on every tab. Its first button says
what is listened to (for example "Japanese ⇄ English · Microphone") and opens the choices: the languages, their swap
and the audio input. Choose them, then press "Start translating" at the right end of the bar; the choices cannot be
changed while listening. Each line starts with a short code for its language (JA, EN, ZH), for what was said and for
its translations.

The header at the top is the session on screen: its name, what can be done with it (speakers, rebuilding from
the recording, download), and at the far end the usage and the settings. In a narrow window the session's buttons show
only their icons.

## Languages

For a meeting in three languages, pick one more in the third language menu of those choices ("+ Add a language"; choosing it again goes
back to two). Every sentence is then translated into the other two, each translation on its own line with a tag for
its language, as in this meeting in Japanese, English and Chinese:

![A meeting in Japanese, English and Chinese: each sentence with its translations into the other two languages, each on a line led by its language code](/img/three-languages.png)

Speech in a language that is none of the selected ones is translated into all of them. To have it translated into one
of them only, choose that language under "When a language other than the selected ones is spoken, translate into" in
settings. With two languages, the app recognizes such speech by its writing system (Hindi in a Japanese and English
meeting) and shows both translations, each on its own tagged line; speech in a language written like one of the two
(French when English is selected) is translated into the first language, or into the one chosen in settings.

For a meeting in one language, choose "Do not translate" in place of the second language and press "Start
transcribing". The transcript is written in the language spoken, in one column, and no translation is requested; the
summary, the questions and rebuilding from the recording work as in any session. The choice belongs to the session, like its
languages. Lines translated before it was made keep their translation.

## Audio input

- **Microphone**: for a meeting in the room.
- **PC audio**: what is playing on the computer, for the other side of an online meeting.
- **Microphone + PC audio**: both. The microphone also picks up the speakers, so use earphones.

On macOS, PC audio needs macOS 14.2 or later and one permission: allow Twinscript in
System Settings → Privacy & Security → Screen & System Audio Recording → "System Audio Recording Only", then reopen the app.
If the permission is missing, the app tells you where to allow it. Permissions are kept when you update, because every
release is signed with the same certificate. If PC audio stays silent or macOS keeps asking after an update, remove
Twinscript from "System Audio Recording Only" (and "Microphone") with the − button, then open the app and allow it again.

## Captions on top of other apps

The caption window button (in the bottom bar) moves the caption area into a frameless, translucent window that stays on top of
everything else, including full-screen slides and meeting apps. Drag it to move it; close it with ×. The "Captions"
group in settings changes it while you listen:

- **Show**: source and translation, or translation only. A sentence shows its source until its translation arrives.
  This applies to the caption area in the main window too.
- **Caption window text size**, separate from the text size of the main window.
- **Caption window background opacity**, 0 to 100%. The text keeps a dark outline, readable over any background.
- **Let clicks pass through the caption window**: clicks go to the app underneath. While it is on, the caption window
  cannot be moved or closed with the mouse; hide it with the caption window button or the shortcut below.

## Reading translations aloud {#reading-translations-aloud}

"Read translations aloud" in settings speaks each finished translation into the language you choose (or, with two
languages, into both) with the voices of your operating system; sentences still being spoken are not read. It takes
effect at once, also while listening. With three languages you choose one of them, and only the translations into it
are read; sentences spoken in that language are not. With two languages it needs different writing systems (such as
Japanese and English), because that is how the app tells which language a translation is in. Use headphones: from
speakers, the microphone picks up the voice and transcribes it again.

In the desktop app on Windows, reading aloud is not available while PC audio is captured ("PC audio" or
"Microphone + PC audio"): PC audio there is everything the computer plays, the app's own voice included, so the app
would transcribe and translate it again. The choice in settings is kept and applies again with the microphone.

## Shortcuts

These work from any app while Twinscript is running. They can be turned off in settings, which also show a shortcut
as unavailable when another app already uses it. The keys cannot be changed.

| Action | macOS | Windows |
| --- | --- | --- |
| Start / stop translating | ⇧⌘T | Ctrl+Shift+T |
| Show / hide the caption window | ⇧⌘C | Ctrl+Shift+C |

## Terms and corrections

Register company and product names, one per line, under "Terms and corrections" in settings, so that they are
recognized; a line `wrong => right` corrects a mishearing in the transcript, also in one
[made from a recording or an audio file](./after-a-meeting#rebuilding-the-transcript-from-the-recording). Terms help
recognition only while listening. The glossary and meeting background,
a separate setting, are used [for translation](./how-it-translates).
