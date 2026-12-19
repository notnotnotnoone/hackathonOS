// Fake-data behaviors and boxes for the Behaviors playground and parser checks.
// Runtime relative imports MUST keep the `.ts` extension so plain Node tests can import this file.

import type { BehaviorRecord, BoxRef } from './types.ts'

/** Two short V1 behaviors: one with a ghost part (@Network), one with an ELSE branch. */
export const SAMPLE_BEHAVIORS: BehaviorRecord[] = [
  {
    name: 'voice-submit',
    title: 'Voice submit',
    home: 'voice',
    text: `ON @Voice.release(audio):
  IF audio.duration < @Voice.minDuration:
    @Voice.reset()
    RETURN
  IF @Network.offline:
    @Quiz.saveDraft(audio)
    @Voice.setState("retry")
    RETURN
  question = @Quiz.next(audio.transcript)
  @Screen.show(question)`,
  },
  {
    name: 'skip-question',
    title: 'Skip question',
    home: 'screen',
    text: `ON @Screen.skip():
  IF @Quiz.canSkip():
    @Quiz.next()
    @Screen.show(@Quiz.current())
  ELSE:
    @Screen.toast("Finish this question first")`,
  },
]

/** Matching fake boxes for SAMPLE_BEHAVIORS. Network does not exist yet, so it stays a ghost pill. */
export const SAMPLE_BOXES: BoxRef[] = [
  {
    id: 'box-voice',
    parent: null,
    title: 'Voice',
    path: 'voice',
    note: 'Hold to talk, release to send. The mic opens on press and closes on release.',
    status: 'solid',
    owner: 'Sam',
  },
  {
    id: 'box-waveform',
    parent: 'box-voice',
    title: 'Waveform',
    path: 'voice/waveform',
    note: 'Live audio waveform while the student is talking.',
    status: 'building',
    owner: 'Priya',
  },
  {
    id: 'box-quiz',
    parent: null,
    title: 'Quiz',
    path: 'quiz',
    note: 'Questions, drafts and the next-question picker.',
    status: 'building',
    owner: 'Lee',
    files: ['src/quiz-data/**'],
  },
  {
    id: 'box-screen',
    parent: null,
    title: 'Screen',
    path: 'screen',
    note: 'What the student sees while the quiz runs.',
    status: 'solid',
    owner: 'Sam',
  },
]
